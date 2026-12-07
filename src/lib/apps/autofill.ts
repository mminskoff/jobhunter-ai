/*
 * Application form pre-fill. Fills ONLY the applicant's own contact fields and attaches the approved
 * resume, then stops. It never clicks a button, never submits, and leaves every other question
 * (work authorization, sponsorship, salary, demographics, custom questions) for the person.
 *
 * No "@/" imports here: Playwright tests import this file directly.
 */
import type { Frame, Page } from "playwright-core";

export interface Applicant {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  website?: string;
  linkedin?: string;
  github?: string;
  location?: string;
  currentCompany?: string;
}

export interface FieldInfo {
  idx: string;
  tag: string;
  type: string;
  descriptor: string; // label + name + id + placeholder + aria, lowercased
  label: string; // best human label
  required: boolean;
  filled: boolean;
  visible: boolean;
}

export interface FillReport {
  url: string;
  filled: { field: string; label: string }[];
  resumeAttached: string | null;
  needsYou: string[]; // required fields still empty after pre-fill
  skipped: string[]; // fields we deliberately don't touch
  warnings: string[];
}

type Key = keyof Applicant | "fullName";

// Order matters: the first matching rule wins for a field. `not` guards against near-misses
// ("company name" is not your name; "first name of reference" is not yours).
const NOT_MINE = /(company|employer|organi[sz]ation|school|university|reference|\breferr|emergency|recruiter|manager|hiring|preferred|pronoun|nick)/;
const RULES: { key: Key; match: RegExp; not?: RegExp }[] = [
  { key: "firstName", match: /(first|given|fore)[ _-]?name|\bfname\b/, not: NOT_MINE },
  { key: "lastName", match: /(last|family|sur)[ _-]?name|\blname\b/, not: NOT_MINE },
  { key: "fullName", match: /^(\* ?)?(full |legal |your )?name\b|\bfull[ _-]?name\b|^name\b|\bname\s*\*?$/, not: NOT_MINE },
  { key: "email", match: /e-?mail/, not: /(confirm|re-?enter|\breferr|reference|manager)/ },
  { key: "phone", match: /phone|mobile|\btel\b|telephone/, not: /(reference|emergency|\breferr)/ },
  { key: "linkedin", match: /linked ?in/ },
  { key: "github", match: /git ?hub/ },
  { key: "website", match: /portfolio|personal (web)?site|website|\bblog\b|other (url|link|website)|urls\[(portfolio|other)\]/, not: /(company|linked ?in|git ?hub|twitter|\bx\.com|password)/ },
  { key: "location", match: /^(\* ?)?(current )?(location|city)\b|where are you (located|based)|current location|city,? state/, not: /(relocat|willing|office|preferred|which of our)/ },
  { key: "currentCompany", match: /current (company|employer)|^(\* ?)?company\b|\borg\b|organi[sz]ation/, not: /(previous|past|reference|why|desired|school)/ },
];

// Things we never fill, even when we could guess. Listed back to the user as "left for you".
const SENSITIVE = /(authori[sz]|sponsor|visa|citizen|clearance|salary|compensation|\bpay\b|gender|race|ethnic|veteran|disab|hispanic|sexual|orientation|\bage\b|birth|ssn|social security|criminal|conviction|consent|agree|acknowledg|certif|signature|how did you hear|\breferr)/;

// Some TS runners (tsx/esbuild) wrap named inner functions in __name(...), which doesn't exist in the
// page. Define a no-op first; a string evaluate isn't transformed, so this always works.
const shim = (frame: Frame) => frame.evaluate("globalThis.__name = globalThis.__name || ((f) => f)");

/** Collects form fields in one frame and tags each with data-jh-idx so it can be filled by locator. */
async function scanFrame(frame: Frame, offset: number): Promise<FieldInfo[]> {
  await shim(frame);
  return frame.evaluate((start) => {
    const out: {
      idx: string; tag: string; type: string; descriptor: string; label: string; required: boolean; filled: boolean; visible: boolean;
    }[] = [];
    const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    const labelFor = (el: HTMLElement): string => {
      const parts: string[] = [];
      const labels = (el as HTMLInputElement).labels;
      if (labels) for (const l of Array.from(labels)) parts.push(clean(l.textContent));
      const lb = el.getAttribute("aria-labelledby");
      if (lb) for (const id of lb.split(/\s+/)) parts.push(clean(document.getElementById(id)?.textContent));
      if (el.getAttribute("aria-label")) parts.push(clean(el.getAttribute("aria-label")));
      if (!parts.filter(Boolean).length) {
        // Ashby-style: label is a sibling inside the field container.
        let p: HTMLElement | null = el.parentElement;
        for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
          const l = p.querySelector("label, legend, [class*='label' i]");
          if (l && !l.contains(el)) { parts.push(clean(l.textContent)); break; }
        }
      }
      // A <label> and aria-labelledby often point at the same text; keep each distinct text once.
      const uniq: string[] = [];
      for (const p of parts.filter(Boolean)) if (!uniq.some((u) => u === p || u.replace(/\s*[*✱]\s*$/, "") === p.replace(/\s*[*✱]\s*$/, ""))) uniq.push(p);
      return uniq.join(" ").slice(0, 160);
    };
    // Question text for a radio/checkbox group whose options are plain labels (Lever, Ashby).
    const questionFor = (el: HTMLElement): string => {
      let p: HTMLElement | null = el.parentElement;
      for (let i = 0; i < 7 && p; i++, p = p.parentElement) {
        const q = p.querySelector("legend, [class*='question' i][class*='title' i], [class*='label' i]:not(label):not(input):not(span)");
        if (q && !q.contains(el)) return clean(q.textContent);
      }
      return "";
    };
    const els = Array.from(document.querySelectorAll<HTMLElement>("input, textarea, select"));
    let n = start;
    for (const el of els) {
      const type = (el.getAttribute("type") || (el.tagName === "TEXTAREA" ? "textarea" : el.tagName === "SELECT" ? "select" : "text")).toLowerCase();
      if (["hidden", "submit", "button", "image", "reset", "search", "password"].includes(type)) continue;
      const idx = String(n++);
      el.setAttribute("data-jh-idx", idx);
      const isChoice = type === "radio" || type === "checkbox";
      // For Yes/No choices the question lives on the group (fieldset legend or radiogroup label), not the option.
      let groupLabel = "";
      if (isChoice) {
        const fs = el.closest("fieldset");
        const rg = el.closest("[role='radiogroup'], [role='group']");
        groupLabel = clean(fs?.querySelector("legend")?.textContent) ||
          clean(rg?.getAttribute("aria-label")) ||
          clean(rg?.getAttribute("aria-labelledby") ? document.getElementById(rg.getAttribute("aria-labelledby")!)?.textContent : "") ||
          questionFor(el);
      }
      const own = labelFor(el);
      const label = groupLabel || own;
      const descriptor = [groupLabel, own, el.getAttribute("name"), el.id, el.getAttribute("placeholder"), el.getAttribute("autocomplete")]
        .map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const visible = type === "file" || (r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none");
      const required = (el as HTMLInputElement).required || el.getAttribute("aria-required") === "true" || /\*\s*$/.test(label);
      const value = (el as HTMLInputElement).value;
      const name = el.getAttribute("name");
      const filled = type === "radio" && name
        ? Boolean(document.querySelector(`input[type="radio"][name="${CSS.escape(name)}"]:checked`))
        : isChoice ? (el as HTMLInputElement).checked
        : type === "file" ? Boolean((el as HTMLInputElement).files?.length) : Boolean(value && value.trim());
      out.push({ idx, tag: el.tagName.toLowerCase(), type, descriptor, label: label || clean(el.getAttribute("name")) || el.id || type, required, filled, visible });
    }
    return out;
  }, offset);
}

export function valueFor(a: Applicant, key: Key): string | undefined {
  if (key === "fullName") return `${a.firstName} ${a.lastName}`.trim();
  const v = a[key];
  return v && String(v).trim() ? String(v).trim() : undefined;
}

/** Decide which applicant value (if any) belongs in a field. Pure; unit-tested. */
export function classifyField(f: Pick<FieldInfo, "type" | "descriptor" | "tag">): Key | "resume" | "coverLetter" | "sensitive" | null {
  const d = f.descriptor;
  if (f.type === "file") {
    if (/cover/.test(d)) return "coverLetter";
    if (/resume|résumé|\bcv\b|curriculum/.test(d) || !d) return "resume";
    return null;
  }
  if (f.tag === "select" || ["checkbox", "radio"].includes(f.type)) return SENSITIVE.test(d) ? "sensitive" : null;
  if (SENSITIVE.test(d)) return "sensitive";
  if (f.type === "email") return /confirm|re-?enter/.test(d) ? null : "email";
  if (f.type === "tel") return "phone";
  for (const r of RULES) if (r.match.test(d) && !(r.not && r.not.test(d))) return r.key;
  return null;
}

async function allFields(page: Page) {
  const fields: { frame: Frame; info: FieldInfo }[] = [];
  const errors: string[] = [];
  let offset = 0;
  for (const frame of page.frames()) {
    try {
      const infos = await scanFrame(frame, offset);
      offset += infos.length;
      for (const info of infos) fields.push({ frame, info });
    } catch (e) {
      // A detached ad/analytics frame is normal; keep the message in case nothing could be scanned.
      errors.push((e as Error).message.split("\n")[0]);
    }
  }
  return { fields, errors };
}

/**
 * Pre-fill the open application page. With dryRun, reports what it would do and changes nothing.
 * Never clicks anything and never submits.
 */
export async function prefillApplication(page: Page, a: Applicant, resumePath: string | null, opts: { dryRun?: boolean } = {}): Promise<FillReport> {
  const report: FillReport = { url: page.url(), filled: [], resumeAttached: null, needsYou: [], skipped: [], warnings: [] };
  const { fields, errors } = await allFields(page);
  if (!fields.length) {
    report.warnings.push(errors.length && errors.length === page.frames().length
      ? `Couldn't read this page's form (${errors[0]}).`
      : "No form fields found on this page. It may need you to click an Apply button first, or require sign-in.");
  }
  const used = new Set<Key>();
  const done = new Set<string>(); // data-jh-idx of fields we filled
  let resumeDone = false;

  for (const { frame, info } of fields) {
    const kind = classifyField(info);
    const loc = frame.locator(`[data-jh-idx="${info.idx}"]`);
    if (kind === "sensitive") { if (!report.skipped.includes(info.label)) report.skipped.push(info.label); continue; }
    if (kind === "coverLetter") continue;
    if (kind === "resume") {
      if (resumeDone || info.filled) continue;
      if (!resumePath) { report.warnings.push("No approved resume PDF to attach. Approve and export one first."); resumeDone = true; continue; }
      if (!opts.dryRun) await loc.setInputFiles(resumePath);
      done.add(info.idx);
      report.resumeAttached = resumePath.split("/").pop() ?? resumePath;
      resumeDone = true;
      continue;
    }
    if (!kind || info.filled || !info.visible) continue;
    // Fill each kind once (a second "email" box is usually a confirmation or a reference's email).
    if (used.has(kind)) continue;
    const value = valueFor(a, kind);
    if (!value) continue;
    if (!opts.dryRun) {
      await loc.fill(value);
      await loc.evaluate((el) => { (el as HTMLElement).style.outline = "2px solid #16a34a"; (el as HTMLElement).style.outlineOffset = "1px"; });
    }
    used.add(kind);
    report.filled.push({ field: kind, label: info.label });
    done.add(info.idx);
  }

  // What's still required and empty once we're done is the person's to answer.
  const after = opts.dryRun ? fields.map((f) => f.info) : (await allFields(page)).fields.map((f) => f.info);
  // Required, still empty, and actually on screen (text fields hidden by the page are internal duplicates).
  const norm = (l: string) => l.replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
  const seen = new Set<string>();
  report.needsYou = after
    .filter((f) => f.required && !f.filled && !done.has(f.idx) && (f.visible || ["file", "radio", "checkbox"].includes(f.type)))
    .filter((f) => !(f.type === "file" && report.resumeAttached && classifyField(f) === "resume"))
    .map((f) => norm(f.label))
    .filter((l) => l && !seen.has(l) && (seen.add(l), true));

  if (!opts.dryRun) await showBanner(page, report);
  return report;
}

/** A fixed banner on the page so it's obvious what was filled and that submitting is up to you. */
async function showBanner(page: Page, r: FillReport) {
  await shim(page.mainFrame());
  const text = `JobHunter pre-filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"} (green outline)` +
    (r.resumeAttached ? ` and attached ${r.resumeAttached}` : "") +
    `. Review everything, answer the remaining questions${r.needsYou.length ? ` (${r.needsYou.length} required)` : ""}, then click Submit yourself. JobHunter never submits.`;
  await page.evaluate((t) => {
    document.getElementById("jobhunter-banner")?.remove();
    const b = document.createElement("div");
    b.id = "jobhunter-banner";
    b.textContent = t;
    b.setAttribute("role", "status");
    Object.assign(b.style, {
      position: "fixed", top: "0", left: "0", right: "0", zIndex: "2147483647", background: "#1d4a91", color: "white",
      font: "14px/1.4 -apple-system, system-ui, sans-serif", padding: "10px 44px 10px 14px", boxShadow: "0 2px 8px rgba(0,0,0,.25)",
    });
    const x = document.createElement("button");
    x.textContent = "×";
    x.setAttribute("aria-label", "Dismiss");
    Object.assign(x.style, { position: "absolute", right: "10px", top: "6px", background: "none", border: "0", color: "white", fontSize: "20px", cursor: "pointer" });
    x.onclick = () => b.remove();
    b.appendChild(x);
    document.body.appendChild(b);
  }, text);
}
