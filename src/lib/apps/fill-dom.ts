/*
 * Application form filler that runs inside the application page itself (the Sprung Back Chrome
 * extension injects it when you click its toolbar button). Fills ONLY the applicant's own contact
 * fields, the voluntary self-identification answers they saved in Settings, the resume, and (on Workday)
 * dropdowns with a saved answer and Work Experience entries copied from the resume, then stops. The only
 * buttons it presses are Workday dropdowns and Work Experience's own "Add". It never submits or presses
 * Save and Continue, and leaves every other question (work authorization, sponsorship, salary, consent,
 * custom questions, dates of past jobs) for the person.
 *
 * Plain DOM code with no imports: it is bundled into extension/fill.js by scripts/build-extension.ts.
 */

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
  address?: string;
  postalCode?: string;
  /** Your jobs from your resume, newest first, for Workday's Work Experience entries. */
  experience?: WorkEntry[];
  selfId?: Partial<Record<SelfIdKind, string>>;
}

export interface WorkEntry { title: string; company: string; description: string }

/** Voluntary self-identification (EEO) questions Fill can answer from your saved Settings. */
export type SelfIdKind = "gender" | "race" | "hispanic" | "veteran" | "disability";

/** What the extension gets from the app (GET /api/fill?url=…) and hands to fillApplication. */
export interface FillData {
  applicant: Applicant;
  job: { id: string; title: string; company: string; status: string } | null;
  /** kind "master" = your own resume file unchanged (no approved tailored version for this job). */
  resume: { filename: string; base64: string; kind?: "tailored" | "master" } | null;
  appUrl: string;
}

export interface FillReport {
  url: string;
  filled: { field: string; label: string }[];
  resumeAttached: string | null;
  resumeKind?: "tailored" | "master";
  needsYou: string[]; // required fields still empty after filling
  skipped: string[]; // fields deliberately left alone
  warnings: string[];
  tips?: string[]; // site-specific how-to lines shown in the panel (e.g. Workday)
}

export interface FieldInfo {
  tag: string;
  type: string;
  descriptor: string; // label + name + id + placeholder + autocomplete, lowercased
  label: string;
  required: boolean;
  filled: boolean;
  visible: boolean;
  option?: string; // a radio/checkbox's own label, e.g. "Male" in a "Gender" group
}

type Key = Exclude<keyof Applicant, "selfId" | "experience"> | "fullName" | "city" | "state";

// Order matters: the first matching rule wins. `not` guards against near-misses
// ("company name" is not your name; "first name of reference" is not yours).
const NOT_MINE = /(company|employer|organi[sz]ation|school|university|reference|\breferr|emergency|recruiter|manager|hiring|preferred|pronoun|nick)/;
const RULES: { key: Key; match: RegExp; not?: RegExp }[] = [
  { key: "fullName", match: /first (and|&) last name|full (legal )?name|legal name/, not: NOT_MINE },
  { key: "firstName", match: /(first|given|fore)[ _-]?name|\bfname\b/, not: NOT_MINE },
  { key: "lastName", match: /(last|family|sur)[ _-]?name|\blname\b/, not: NOT_MINE },
  { key: "fullName", match: /^(\* ?)?(full |legal |your )?name\b|\bfull[ _-]?name\b|^name\b|\bname\s*\*?$/, not: NOT_MINE },
  { key: "email", match: /e-?mail/, not: /(confirm|re-?enter|\breferr|reference|manager)/ },
  { key: "phone", match: /phone|mobile|\btel\b|telephone/, not: /(reference|emergency|\breferr)/ },
  { key: "linkedin", match: /linked ?in/ },
  { key: "github", match: /git ?hub/ },
  { key: "website", match: /portfolio|personal (web)?site|website|\bblog\b|other (url|link|website)|urls\[(portfolio|other)\]/, not: /(company|linked ?in|git ?hub|twitter|\bx\.com|password)/ },
  { key: "address", match: /address ?line ?1|addressline1|street address|^(\* ?)?(mailing |home )?address\b/, not: /(e-?mail|web|\bip\b|line ?2|company|employer|school)/ },
  { key: "postalCode", match: /postal|\bzip\b|zip ?code/ },
  { key: "city", match: /^(\* ?)?city\b(?!,? ?\/? ?state)|address--city|addresssection_city/, not: /(relocat|willing|office|preferred|which of our)/ },
  { key: "state", match: /^(\* ?)?(state|province)\b(?! of)/, not: /(statement|united states)/ },
  { key: "location", match: /^(\* ?)?(current )?(location|city)\b|where are you (located|based)|current location|city,? state/, not: /(relocat|willing|office|preferred|which of our)/ },
  { key: "currentCompany", match: /current (company|employer)|(current or )?most recent (company|employer)|^(\* ?)?company\b|\borg\b|organi[sz]ation/, not: /(previous|past|reference|why|desired|school)/ },
];

// Never filled, even when a guess is possible. Listed back to the person as "left for you".
const SENSITIVE = /(authori[sz]|sponsor|visa|citizen|clearance|salary|compensation|\bpay\b|gender|race|ethnic|veteran|disab|hispanic|sexual|orientation|\bage\b|birth|ssn|social security|criminal|conviction|consent|agree|acknowledg|certif|signature|how did you hear|\breferr)/;

/** Which self-identification question a select or choice group is asking, if any. Pure; unit-tested. */
export function selfIdKind(d: string): SelfIdKind | null {
  if (/sexual|orientation|transgender|pronoun/.test(d)) return null;
  if (/veteran/.test(d)) return "veteran";
  if (/disab/.test(d)) return "disability";
  if (/\brace\b|ethnic/.test(d)) return "race";
  if (/hispanic|latin[oax]/.test(d)) return "hispanic";
  if (/\bgender\b|\bsex\b/.test(d)) return "gender";
  return null;
}

const DECLINE = /decline|prefer not|don.?t (wish|want)|do not (wish|want)|not (wish|want) to|choose not|rather not|not to (answer|disclose|say|self)/;
const ANSWERS: Record<SelfIdKind, Record<string, RegExp>> = {
  gender: { male: /^(male|man)\b/, female: /^(female|woman)\b/, nonbinary: /non-?binary/, decline: DECLINE },
  race: {
    white: /^white\b/, black: /^black\b/, asian: /^asian\b/, hispanic: /^hispanic|^latin/, native: /american indian|alaska/,
    pacific: /hawaiian|pacific/, two: /two or more/, decline: DECLINE,
  },
  hispanic: { no: /^no\b|not hispanic/, yes: /^yes\b/, decline: DECLINE },
  veteran: { not: /\bnot a (protected )?veteran|i am not\b|^no\b/, protected: /^i identify as|^yes\b|protected veteran$/, decline: DECLINE },
  disability: { no: /^no\b|do(n.?t| not) have a disability/, yes: /^yes\b/, decline: DECLINE },
};

/** Index of the option matching your saved answer, or -1. Decline answers are checked first so "No, I don't wish to answer" isn't read as "No". */
export function pickOption(kind: SelfIdKind, answer: string, options: string[]): number {
  const re = ANSWERS[kind][answer];
  if (!re) return -1;
  const norm = options.map((o) => o.replace(/\s+/g, " ").trim().toLowerCase());
  if (kind === "veteran" && answer === "not") {
    const exact = norm.findIndex((o) => /not a protected veteran/.test(o) && !DECLINE.test(o));
    if (exact >= 0) return exact;
  }
  return norm.findIndex((o) => (answer === "decline" ? re.test(o) : re.test(o) && !DECLINE.test(o)));
}

export function valueFor(a: Applicant, key: Key): string | undefined {
  if (key === "fullName") return `${a.firstName} ${a.lastName}`.trim();
  if (key === "city") return a.location?.split(",")[0]?.trim() || undefined;
  if (key === "state") return a.location?.split(",")[1]?.trim() || undefined;
  const v = a[key];
  return v && String(v).trim() ? String(v).trim() : undefined;
}

/** Decide which applicant value (if any) belongs in a field. Pure; unit-tested. */
export function classifyField(f: Pick<FieldInfo, "type" | "descriptor" | "tag">): Key | "resume" | "coverLetter" | "sensitive" | `self:${SelfIdKind}` | null {
  const d = f.descriptor;
  if (f.type === "file") {
    if (/cover/.test(d)) return "coverLetter";
    if (/resume|résumé|\bcv\b|curriculum|file-upload-input-ref/.test(d) || !d) return "resume";
    return null;
  }
  if (f.tag === "select" || ["checkbox", "radio"].includes(f.type)) {
    const k = selfIdKind(d);
    if (k) return `self:${k}`;
    return SENSITIVE.test(d) ? "sensitive" : null;
  }
  if (SENSITIVE.test(d)) return "sensitive";
  if (f.type === "email") return /confirm|re-?enter/.test(d) ? null : "email";
  if (f.type === "tel") return "phone";
  for (const r of RULES) if (r.match.test(d) && !(r.not && r.not.test(d))) return r.key;
  return null;
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function labelFor(el: HTMLElement, doc: Document): string {
  const parts: string[] = [];
  const labels = (el as HTMLInputElement).labels;
  if (labels) for (const l of Array.from(labels)) parts.push(clean(l.textContent));
  const lb = el.getAttribute("aria-labelledby");
  if (lb) for (const id of lb.split(/\s+/)) parts.push(clean(doc.getElementById(id)?.textContent));
  if (el.getAttribute("aria-label")) parts.push(clean(el.getAttribute("aria-label")));
  if (!parts.filter(Boolean).length) {
    // Ashby/Lever style: the label is a sibling inside the field container.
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
}

// Question text for a radio/checkbox group whose options are plain labels (Lever, Ashby).
function questionFor(el: HTMLElement): string {
  let p: HTMLElement | null = el.parentElement;
  for (let i = 0; i < 7 && p; i++, p = p.parentElement) {
    const q = p.querySelector("legend, [class*='question' i][class*='title' i], [class*='label' i]:not(label):not(input):not(span)");
    if (q && !q.contains(el)) return clean(q.textContent);
  }
  return "";
}

/** The page's own form fields, with what each one is and whether it already has a value. */
export function scanFields(doc: Document): { el: HTMLElement; info: FieldInfo }[] {
  const out: { el: HTMLElement; info: FieldInfo }[] = [];
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>("input, textarea, select"))) {
    if (el.closest("#jobhunter-banner")) continue;
    // Never touch CAPTCHA or anti-bot fields.
    if (/captcha|recaptcha|hcaptcha|turnstile/i.test(`${el.getAttribute("name") ?? ""} ${el.id} ${el.className}`)) continue;
    const type = (el.getAttribute("type") || (el.tagName === "TEXTAREA" ? "textarea" : el.tagName === "SELECT" ? "select" : "text")).toLowerCase();
    if (["hidden", "submit", "button", "image", "reset", "search", "password"].includes(type)) continue;
    const isChoice = type === "radio" || type === "checkbox";
    // For Yes/No choices the question lives on the group (fieldset legend or radiogroup label), not the option.
    let groupLabel = "";
    if (isChoice) {
      const fs = el.closest("fieldset");
      const rg = el.closest("[role='radiogroup'], [role='group']");
      const rgBy = rg?.getAttribute("aria-labelledby");
      groupLabel = clean(fs?.querySelector("legend")?.textContent) || clean(rg?.getAttribute("aria-label")) ||
        clean(rgBy ? doc.getElementById(rgBy)?.textContent : "") || questionFor(el);
    }
    const own = labelFor(el, doc);
    const label = groupLabel || own;
    const descriptor = [groupLabel, own, el.getAttribute("name"), el.id, el.getAttribute("placeholder"), el.getAttribute("autocomplete"), el.getAttribute("data-automation-id")]
      .map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
    const r = el.getBoundingClientRect();
    const style = doc.defaultView?.getComputedStyle(el);
    const visible = type === "file" || (r.width > 0 && r.height > 0 && style?.visibility !== "hidden" && style?.display !== "none");
    const required = (el as HTMLInputElement).required || el.getAttribute("aria-required") === "true" || /\*\s*$|✱\s*$/.test(label);
    const name = el.getAttribute("name");
    const filled = type === "radio" && name
      ? Boolean(doc.querySelector(`input[type="radio"][name="${CSS.escape(name)}"]:checked`))
      : isChoice ? (el as HTMLInputElement).checked
      : type === "file" ? Boolean((el as HTMLInputElement).files?.length) : Boolean((el as HTMLInputElement).value?.trim());
    const option = isChoice ? own || clean(el.getAttribute("value")) : undefined;
    out.push({ el, info: { tag: el.tagName.toLowerCase(), type, descriptor, label: label || clean(name) || el.id || type, required, filled, visible, option } });
  }
  return out;
}

/**
 * How much this page (or frame) looks like a job application form: contact fields count 1, a resume
 * upload counts 3. Used to pick the one frame to fill, so a newsletter box on a company page is ignored.
 */
export function formScore(doc: Document): number {
  let score = 0;
  for (const { info } of scanFields(doc)) {
    const k = classifyField(info);
    if (k === "resume") score += 3;
    else if (k && k !== "sensitive" && k !== "coverLetter" && !isSelfId(k) && info.visible) score += 1;
  }
  return score;
}

/** Set a value the way typing would, so React/Vue-controlled inputs notice the change. */
const JOB_TITLE = /\bjob ?title\b|jobtitle/;
const COMPANY = /compan/;

/** Work-experience entries on the page (Workday's My Experience): each block's job title, company and description boxes. */
export function experienceBlocks(doc: Document) {
  const fields = scanFields(doc);
  const out: { block: HTMLElement; title: HTMLInputElement; company?: HTMLInputElement; description?: HTMLTextAreaElement }[] = [];
  for (const t of fields.filter((f) => f.info.tag === "input" && JOB_TITLE.test(f.info.descriptor))) {
    let block: HTMLElement | null = null;
    for (let p = t.el.parentElement, i = 0; p && i < 8; p = p.parentElement, i++) {
      if (fields.some((f) => f.el !== t.el && p!.contains(f.el) && COMPANY.test(f.info.descriptor))) { block = p; break; }
    }
    if (!block) continue;
    const inBlock = fields.filter((f) => block!.contains(f.el));
    out.push({
      block,
      title: t.el as HTMLInputElement,
      company: inBlock.find((f) => f.info.tag === "input" && COMPANY.test(f.info.descriptor))?.el as HTMLInputElement | undefined,
      description: inBlock.find((f) => f.info.tag === "textarea")?.el as HTMLTextAreaElement | undefined,
    });
  }
  return out;
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

function attachFile(el: HTMLInputElement, file: File) {
  const dt = new DataTransfer();
  dt.items.add(file);
  el.files = dt.files;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export function base64ToFile(b64: string, filename: string): File {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type: "application/pdf" });
}

const mark = (el: HTMLElement) => { el.style.outline = "2px solid #16a34a"; el.style.outlineOffset = "1px"; };

const isSelfId = (k: ReturnType<typeof classifyField>): k is `self:${SelfIdKind}` => typeof k === "string" && k.startsWith("self:");

/** Choose a select option the way a person would, so React-controlled selects notice. */
function chooseSelect(el: HTMLSelectElement, index: number) {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(el, el.options[index].value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Fill the application form on this page. Never clicks anything and never submits. */
export function fillApplication(doc: Document, data: Pick<FillData, "applicant" | "resume">): FillReport {
  const report: FillReport = { url: doc.location?.href ?? "", filled: [], resumeAttached: null, needsYou: [], skipped: [], warnings: [] };
  const fields = scanFields(doc);
  if (!fields.length) report.warnings.push("No form fields found on this page. You may need to click the site's Apply button first, then press Fill again.");
  const used = new Set<Key>();
  const done = new Set<HTMLElement>();
  let resumeDone = false;
  // A past job's "Company" or "Location" box is not yours to fill with your current details.
  const blocks = experienceBlocks(doc).map((b) => b.block);

  for (const { el, info } of fields) {
    if (blocks.some((b) => b.contains(el))) continue;
    const kind = classifyField(info);
    if (kind === "sensitive") { if (!report.skipped.includes(info.label)) report.skipped.push(info.label); continue; }
    if (isSelfId(kind)) {
      const sk = kind.slice(5) as SelfIdKind;
      const answer = data.applicant.selfId?.[sk];
      const leave = () => { if (!report.skipped.includes(info.label)) report.skipped.push(info.label); };
      if (done.has(el)) continue;
      if (!answer) { leave(); continue; }
      if (info.tag === "select") {
        const sel = el as HTMLSelectElement;
        if (sel.selectedIndex > 0 && sel.value) continue; // already answered
        const i = pickOption(sk, answer, Array.from(sel.options).map((o) => o.textContent ?? ""));
        if (i < 0) { leave(); continue; }
        chooseSelect(sel, i);
        mark(el);
        done.add(el);
        report.filled.push({ field: sk, label: info.label });
        continue;
      }
      // Radio or checkbox group: answer once per group by clicking the matching option (an input, never a button).
      const group = fields.filter((f) => f.info.type === info.type && f.info.label === info.label && classifyField(f.info) === kind);
      group.forEach((f) => done.add(f.el));
      if (group.some((f) => (f.el as HTMLInputElement).checked)) continue;
      const i = pickOption(sk, answer, group.map((f) => f.info.option ?? ""));
      if (i < 0) { leave(); continue; }
      const input = group[i].el as HTMLInputElement;
      input.click();
      if (!input.checked) { input.checked = true; input.dispatchEvent(new Event("change", { bubbles: true })); }
      mark(input.parentElement ?? input);
      report.filled.push({ field: sk, label: info.label });
      continue;
    }
    if (kind === "coverLetter") continue;
    if (kind === "resume") {
      if (resumeDone || info.filled) continue;
      resumeDone = true;
      if (!data.resume) { report.warnings.push("No approved resume for this job yet, so nothing was attached. Approve and export it in Sprung Back, then press Fill again."); continue; }
      if ((doc.body?.textContent ?? "").includes(data.resume.filename)) continue; // already uploaded on this page
      try {
        attachFile(el as HTMLInputElement, base64ToFile(data.resume.base64, data.resume.filename));
        report.resumeAttached = data.resume.filename;
        report.resumeKind = data.resume.kind;
        done.add(el);
      } catch {
        report.warnings.push(`This site didn't accept an attached file. Upload ${data.resume.filename} yourself (it's in your Downloads after “Download PDF”).`);
      }
      continue;
    }
    if (!kind || info.filled || !info.visible) continue;
    if (used.has(kind)) continue; // a second email box is usually a confirmation or a reference's email
    const value = valueFor(data.applicant, kind);
    if (!value) continue;
    setValue(el as HTMLInputElement, value);
    mark(el);
    used.add(kind);
    report.filled.push({ field: kind, label: info.label });
    done.add(el);
  }

  // Whatever is still required and empty is the person's to answer.
  const norm = (l: string) => l.replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
  const seen = new Set<string>();
  report.needsYou = scanFields(doc)
    .filter(({ el, info }) => info.required && !info.filled && !done.has(el) && (info.visible || ["file", "radio", "checkbox"].includes(info.type)))
    .filter(({ info }) => !(info.type === "file" && report.resumeAttached && classifyField(info) === "resume"))
    .map(({ info }) => norm(info.label))
    .filter((l) => l && !seen.has(l) && (seen.add(l), true));
  return report;
}

/* ---------------- Workday ----------------
 * Workday spreads an application over several steps and draws its dropdowns as buttons that open a
 * listbox. On each step Fill types the same contact fields as anywhere else, then picks the dropdowns it
 * has a saved answer for (state, phone type, self-identification). It never presses Save and Continue. */

const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

/** "Montclair, NJ" → { abbr: "NJ", name: "New Jersey" }. Pure; unit-tested. */
export function usState(location: string | undefined): { abbr: string; name: string } | null {
  const part = location?.split(",")[1]?.trim();
  if (!part) return null;
  const up = part.toUpperCase();
  if (US_STATES[up]) return { abbr: up, name: US_STATES[up] };
  const hit = Object.entries(US_STATES).find(([, n]) => n.toLowerCase() === part.toLowerCase());
  return hit ? { abbr: hit[0], name: hit[1] } : null;
}

export function isWorkday(doc: Document): boolean {
  return /(^|\.)myworkday(jobs|site)?\.com$/i.test(doc.location?.hostname ?? "") ||
    Boolean(doc.querySelector('[data-automation-id="applyFlowPage"], [data-automation-id^="legalNameSection"], [data-automation-id="file-upload-input-ref"]'));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor<T>(fn: () => T | null | undefined | false, ms = 2500): Promise<T | null> {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) return null;
    await sleep(50);
  }
}
const shown = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const openOptions = (doc: Document) => Array.from(doc.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"]')).filter(shown);

/** Click the way a mouse does: Workday's widgets listen for mousedown, not just click. */
function press(el: HTMLElement) {
  const view = el.ownerDocument.defaultView;
  for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view }));
  el.click();
}

async function closeListbox(doc: Document, btn: HTMLElement) {
  ((doc.activeElement as HTMLElement | null) ?? btn).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  if (!(await waitFor(() => !openOptions(doc).length, 800))) press(btn); // some versions close on a second click
  await waitFor(() => !openOptions(doc).length, 800);
}

/** Open a Workday dropdown, pick the option `pick` chooses, or close it untouched. Returns the chosen text. */
async function chooseListbox(doc: Document, btn: HTMLElement, pick: (options: string[]) => number): Promise<string | null> {
  if (openOptions(doc).length) await closeListbox(doc, btn);
  press(btn);
  const opts = await waitFor(() => { const o = openOptions(doc); return o.length ? o : null; });
  if (!opts) return null;
  const texts = opts.map((o) => clean(o.textContent));
  const i = pick(texts);
  if (i < 0) { await closeListbox(doc, btn); return null; }
  press(opts[i]);
  await waitFor(() => !openOptions(doc).length, 1500);
  return texts[i];
}

/** Workday's Work Experience "Add" button (never Save and Continue or anything else). */
function addExperienceButton(doc: Document): HTMLElement | null {
  const isAdd = (b: HTMLElement) => /^add( another)?$/i.test(clean(b.textContent)) || /add.*work experience/i.test(b.getAttribute("aria-label") ?? "");
  const heads = Array.from(doc.querySelectorAll<HTMLElement>("h2, h3, h4, legend, [role='heading']")).filter((h) => /^work experience\b/i.test(clean(h.textContent)));
  for (const h of heads) {
    for (let p = h.parentElement, i = 0; p && i < 6; p = p.parentElement, i++) {
      const b = Array.from(p.querySelectorAll<HTMLElement>("button")).find((x) => isAdd(x) && !x.closest("#jobhunter-banner"));
      if (b) return b;
    }
  }
  return null;
}

/**
 * Fill Workday's Work Experience from your resume: job title, company and description for each job not
 * already there, adding entries with the section's own Add button. Dates, location and "I currently work
 * here" are left for you.
 */
async function fillExperience(doc: Document, entries: WorkEntry[], report: FillReport) {
  if (!entries.length) return;
  const low = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const sameJob = (b: ReturnType<typeof experienceBlocks>[number], e: WorkEntry) => {
    const t = low(b.title.value), c = low(b.company?.value ?? ""), ec = low(e.company);
    return t === low(e.title) && (!c || c.includes(ec.split(" – ")[0]) || ec.includes(c));
  };
  let blocks = experienceBlocks(doc);
  if (!blocks.length && !addExperienceButton(doc)) return; // not the My Experience step
  const todo = entries.filter((e) => !blocks.some((b) => sameJob(b, e))).slice(0, 12);
  let added = 0;
  for (const e of todo) {
    let target = blocks.find((b) => !b.title.value.trim() && !(b.company?.value.trim()));
    if (!target) {
      const add = addExperienceButton(doc);
      if (!add) break;
      const before = blocks.length;
      press(add);
      const grown = await waitFor(() => { const now = experienceBlocks(doc); return now.length > before ? now : null; });
      if (!grown) break;
      blocks = grown;
      target = blocks.find((b) => !b.title.value.trim() && !(b.company?.value.trim()));
      if (!target) break;
    }
    setValue(target.title, e.title); mark(target.title);
    if (target.company && !target.company.value.trim()) { setValue(target.company, e.company); mark(target.company); }
    if (target.description && !target.description.value.trim()) { setValue(target.description, e.description); mark(target.description); }
    report.filled.push({ field: "experience", label: `${e.title} · ${e.company}` });
    added++;
  }
  // Re-list what's still required and empty: the first pass ran before these entries existed.
  const lab = (l: string) => l.replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
  const empty = scanFields(doc).filter((f) => f.info.required && !f.info.filled);
  const stillEmpty = new Set(empty.map((f) => lab(f.info.label)));
  report.needsYou = report.needsYou.filter((l) => stillEmpty.has(l) || !/job title|company|description/i.test(l));
  const inBlocks = experienceBlocks(doc).map((b) => b.block);
  for (const f of empty) {
    const l = lab(f.info.label);
    if (l && inBlocks.some((b) => b.contains(f.el)) && !report.needsYou.includes(l)) report.needsYou.push(l);
  }
  if (added < todo.length) report.warnings.push(`Added ${added} of ${todo.length} jobs from your resume. Add the rest with Workday's Add button, then press Fill again.`);
  if (added) (report.tips ??= []).push("Work Experience: enter the From and To dates for each job yourself.");
}

/** Workday-only extras, run after fillApplication on the same step. Never presses Save and Continue. */
export async function fillWorkday(doc: Document, data: Pick<FillData, "applicant">, report: FillReport): Promise<FillReport> {
  const a = data.applicant;
  const st = usState(a.location);
  const norm = (l: string) => l.replace(/\b(select one|required)\b/gi, " ").replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
  const addNeed = (l: string) => { if (l && !report.needsYou.includes(l)) report.needsYou.push(l); };
  const addSkip = (l: string) => { if (l && !report.skipped.includes(l)) report.skipped.push(l); };

  await fillExperience(doc, a.experience ?? [], report);

  for (const btn of Array.from(doc.querySelectorAll<HTMLElement>('button[aria-haspopup="listbox"]'))) {
    if (btn.closest("#jobhunter-banner") || !shown(btn)) continue;
    const current = clean(btn.textContent);
    if (current && !/^select one$/i.test(current)) continue; // already answered
    const label = norm(labelFor(btn, doc)) || norm(clean(btn.getAttribute("aria-label")));
    const d = [label, btn.getAttribute("aria-label"), btn.id, btn.getAttribute("name"), btn.getAttribute("data-automation-id")]
      .map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
    const required = /required/i.test(btn.getAttribute("aria-label") ?? "") || btn.getAttribute("aria-required") === "true" || /[*✱]/.test(labelFor(btn, doc));
    let field = "";
    let picked: string | null = null;
    const sk = selfIdKind(d);
    if (sk) {
      const answer = a.selfId?.[sk];
      if (!answer) { addSkip(label); continue; }
      field = sk;
      picked = await chooseListbox(doc, btn, (o) => pickOption(sk, answer, o));
      if (!picked) { addSkip(label); continue; }
    } else if (SENSITIVE.test(d)) {
      if (required) addNeed(label); else addSkip(label);
      continue;
    } else if (/\b(state|province)\b/.test(d) && !/country/.test(d) && st) {
      field = "state";
      picked = await chooseListbox(doc, btn, (o) => o.findIndex((x) => x.toLowerCase() === st.name.toLowerCase() || x.toUpperCase() === st.abbr));
    } else if (/device type/.test(d)) {
      field = "phoneType";
      picked = await chooseListbox(doc, btn, (o) => o.findIndex((x) => /^(mobile|cell)/i.test(x)));
    }
    if (picked) { mark(btn); report.filled.push({ field, label }); } else if (required) addNeed(label);
  }

  // Self-identification of disability: once your answer is ticked, the form's Date sits next to it. Date = today.
  const disabilityTicked = Array.from(doc.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]'))
    .some((i) => i.checked && /disability/i.test(labelFor(i, doc)));
  if (disabilityTicked) {
    const now = new Date();
    const parts: [string, string][] = [["Month", String(now.getMonth() + 1).padStart(2, "0")], ["Day", String(now.getDate()).padStart(2, "0")], ["Year", String(now.getFullYear())]];
    let n = 0;
    for (const [p, v] of parts) {
      const el = doc.querySelector<HTMLInputElement>(`input[data-automation-id="dateSection${p}-input"]`);
      if (el && !el.value.trim()) { el.focus(); setValue(el, v); n++; }
    }
    if (n) report.filled.push({ field: "date", label: "Date (today)" });
  }

  report.tips = [
    ...(report.tips ?? []),
    "Workday: press Fill again on each step (My Information, My Experience, Voluntary Disclosures, Self Identify). It never presses Save and Continue.",
    ...(report.resumeAttached ? ["Workday reads the attached resume to fill My Experience. Check each job and date it creates."] : []),
  ];
  return report;
}


/**
 * A fixed panel on the page: what was filled, what's left, and a button to record that you
 * submitted. Pressing it only updates your Sprung Back tracker; it doesn't touch the form.
 */
export function showBanner(doc: Document, r: FillReport, job: FillData["job"], onMarkApplied?: () => Promise<string>) {
  doc.getElementById("jobhunter-banner")?.remove();
  const b = doc.createElement("div");
  b.id = "jobhunter-banner";
  b.setAttribute("role", "status");
  Object.assign(b.style, {
    position: "fixed", right: "16px", bottom: "16px", zIndex: "2147483647", width: "340px", maxHeight: "70vh", overflow: "auto",
    background: "#fff", color: "#1f1e1d", border: "1px solid #e8e5da", borderRadius: "12px", boxShadow: "0 8px 30px rgba(0,0,0,.18)",
    font: "13px/1.45 -apple-system, system-ui, sans-serif", padding: "14px 16px",
  });
  const el = (tag: string, text: string, style: Partial<CSSStyleDeclaration> = {}) => {
    const n = doc.createElement(tag);
    n.textContent = text;
    Object.assign(n.style, style);
    return n;
  };
  const x = el("button", "×", { position: "absolute", right: "10px", top: "6px", background: "none", border: "0", fontSize: "20px", cursor: "pointer", color: "#6b6b72" });
  x.setAttribute("aria-label", "Close");
  x.onclick = () => b.remove();
  b.appendChild(x);
  b.appendChild(el("div", "Sprung Back", { fontWeight: "700", color: "#6e56cf", marginBottom: "2px" }));
  if (job) b.appendChild(el("div", `${job.title} · ${job.company}`, { color: "#6b6b72", fontSize: "12px", marginBottom: "8px" }));
  else b.appendChild(el("div", "This page isn't one of your saved jobs, so only your contact details were filled.", { color: "#92400e", fontSize: "12px", marginBottom: "8px" }));

  const line = (ok: boolean, text: string) => b.appendChild(el("div", `${ok ? "✓" : "!"}  ${text}`, { color: ok ? "#15803d" : "#b45309", margin: "2px 0" }));
  line(r.filled.length > 0, r.filled.length ? `Filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"} (green outline)` : "No contact fields found to fill");
  if (r.resumeAttached) line(true, `Attached ${r.resumeAttached}${r.resumeKind === "master" ? " (your master resume)" : ""}`);
  for (const w of r.warnings) line(false, w);
  for (const t of r.tips ?? []) b.appendChild(el("div", `•  ${t}`, { color: "#3f3f46", margin: "4px 0" }));
  if (r.needsYou.length) {
    b.appendChild(el("div", `Still for you (${r.needsYou.length}):`, { fontWeight: "600", marginTop: "8px" }));
    const ul = el("ul", "", { margin: "4px 0 0", paddingLeft: "18px" });
    for (const q of r.needsYou.slice(0, 12)) ul.appendChild(el("li", q));
    b.appendChild(ul);
  }
  b.appendChild(el("div", "Check everything, then press the site's Submit button yourself. Sprung Back never submits.", { marginTop: "10px", color: "#3f3f46" }));
  if (job && onMarkApplied) {
    const btn = el("button", "I submitted it: mark as Applied", {
      marginTop: "10px", width: "100%", padding: "8px 10px", borderRadius: "8px", border: "0", background: "#6e56cf", color: "#fff", fontWeight: "600", cursor: "pointer",
    }) as HTMLButtonElement;
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = "Saving…";
      try { btn.textContent = await onMarkApplied(); } catch (e) { btn.disabled = false; btn.textContent = `Couldn't save: ${(e as Error).message}. Try again`; }
    };
    b.appendChild(btn);
  }
  // In an embedded form (a frame sized to its content), "fixed to the bottom" can be far off screen:
  // put the panel at the top of the form instead and bring it into view.
  const framed = doc.defaultView !== doc.defaultView?.top;
  if (framed) Object.assign(b.style, { position: "absolute", top: "8px", bottom: "auto", right: "8px" });
  doc.body.appendChild(b);
  if (framed) b.scrollIntoView({ block: "nearest" });
}
