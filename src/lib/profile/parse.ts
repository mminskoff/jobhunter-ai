/**
 * Resume → structured MasterProfile.
 * Heuristic parser tuned for single-column resumes with ALL-CAPS section headings
 * (the layout of the source resume). Everything extracted verbatim is marked "verified"
 * with a source reference; anything the heuristics are unsure about is flagged ambiguous.
 */
import type { EarlierRole, Employer, Fact, MasterProfile, Role, SkillGroup } from "../types";

interface Line {
  text: string;
  bullet?: boolean;
  page: number;
}

const isHeading = (s: string) => /^[A-Z][A-Z0-9 ,&·–\-/]{4,}$/.test(s) && /[A-Z]{3,}/.test(s) && s.length < 60;
const isPageHeader = (s: string, name: string) => s.startsWith(name) && /Page\s*\d/i.test(s);
const endsSentence = (s: string) => /[.!?)]["”’]?$/.test(s.trim());

function initials(s: string): string {
  const words = s.replace(/&/g, " ").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words.map((w) => w[0].toUpperCase()).join("");
}

function splitSkillLabel(line: string): { label: string; rest: string } | null {
  const toks = line.split(/\s+/);
  let best: { label: string; rest: string } | null = null;
  for (let n = 1; n <= 3 && n < toks.length; n++) {
    const labelToks = toks.slice(0, n);
    if (!labelToks.every((t) => /^[A-Z&]/.test(t))) break;
    const next = toks[n];
    if (/^[A-Z]/.test(next) && !/,$/.test(labelToks[labelToks.length - 1])) best = { label: labelToks.join(" "), rest: toks.slice(n).join(" ") };
  }
  return best;
}

export function parseResumeText(pages: string[], sourceFile: string): MasterProfile {
  const lines: Line[] = [];
  pages.forEach((p, i) =>
    p
      .split("\n")
      .map((t) => t.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .forEach((raw) => {
        // Bullet glyphs extracted as text ("• Led Ink…") mark a new bullet; keep the words only.
        const bullet = /^[•●▪◦‣]\s*/.test(raw);
        const text = raw.replace(/^[•●▪◦‣]\s*/, "");
        if (text) lines.push({ text, page: i + 1, bullet });
      }),
  );
  const warnings: string[] = [];
  const ref = (page: number, where: string) => `${sourceFile} · p${page} · ${where}`;
  const fact = (id: string, text: string, page: number, where: string, ambiguous = false, reviewNote?: string): Fact => ({
    id,
    text,
    sourceRef: ref(page, where),
    status: ambiguous ? "unverified" : "verified",
    ...(ambiguous ? { ambiguous: true, reviewNote: reviewNote ?? "Extraction boundary uncertain — please review." } : {}),
  });

  const name = lines[0]?.text ?? "";
  const headline = lines[1]?.text ?? "";
  let i = 2;
  const contact = { name, headline, website: "", email: "", phone: "" };
  while (i < lines.length && lines[i].text.length < 60 && !isHeading(lines[i].text)) {
    const t = lines[i].text;
    if (/@/.test(t)) contact.email = t;
    else if (/^\+?[\d\s().-]{7,}$/.test(t)) contact.phone = t;
    else if (/\.[a-z]{2,}/i.test(t)) contact.website = t;
    else break;
    i++;
  }
  const summaryLines: string[] = [];
  const summaryPage = lines[i]?.page ?? 1;
  while (i < lines.length && !isHeading(lines[i].text)) summaryLines.push(lines[i++].text);
  const summary = fact("SUM-1", summaryLines.join(" "), summaryPage, "Summary");
  if (!summary.text) warnings.push("No professional summary found.");

  const employers: Employer[] = [];
  const earlier: EarlierRole[] = [];
  const skills: SkillGroup[] = [];
  const recognition: Fact[] = [];
  const education: Fact[] = [];
  let earlierLabel = "Earlier Experience";

  let section = "";
  let curEmployer: Employer | null = null;
  let curRole: Role | null = null;
  let buf: { text: string; page: number } | null = null;
  const flushBullet = () => {
    if (!buf || !curRole) {
      buf = null;
      return;
    }
    const n = curRole.bullets.length + 1;
    const id = `${initials(curRole.unit)}-${n}`;
    const amb = !endsSentence(buf.text);
    curRole.bullets.push(fact(id, buf.text, buf.page, `Experience › ${curRole.unit} #${n}`, amb, amb ? "Bullet does not end with punctuation; may be merged or truncated." : undefined));
    buf = null;
  };
  let earlierBuf: { company: string; title: string; dates: string; text: string; page: number } | null = null;
  const flushEarlier = () => {
    if (!earlierBuf) return;
    const id = `ERL-${initials(earlierBuf.company)}`;
    earlier.push({
      id,
      company: earlierBuf.company,
      title: earlierBuf.title,
      dates: earlierBuf.dates,
      fact: fact(id, earlierBuf.text, earlierBuf.page, `${earlierLabel} › ${earlierBuf.company}`, !endsSentence(earlierBuf.text)),
    });
    earlierBuf = null;
  };
  let skillBuf: { label: string; text: string; page: number } | null = null;
  const flushSkill = () => {
    if (!skillBuf) return;
    const id = `SKL-${initials(skillBuf.label)}`;
    skills.push({ id, label: skillBuf.label, fact: fact(id, skillBuf.text, skillBuf.page, `Skills › ${skillBuf.label}`) });
    skillBuf = null;
  };
  const blockText: Record<string, { text: string; page: number }> = {};

  for (; i < lines.length; i++) {
    const { text, page } = lines[i];
    if (isPageHeader(text, name)) continue;
    if (isHeading(text)) {
      flushBullet();
      flushEarlier();
      flushSkill();
      const h = text.toUpperCase();
      if (/CONTINUED/.test(h)) section = "experience";
      else if (/EARLIER/.test(h)) {
        section = "earlier";
        earlierLabel = text.replace(/\s+/g, " ").replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase());
      } else if (/EXPERIENCE/.test(h)) section = "experience";
      else if (/SKILL/.test(h)) section = "skills";
      else if (/RECOGNITION|AWARD|HONOR/.test(h)) section = "recognition";
      else if (/EDUCATION/.test(h)) section = "education";
      else {
        section = "other";
        warnings.push(`Unrecognized section "${text}" was not imported.`);
      }
      continue;
    }

    if (section === "experience") {
      const emp = text.match(new RegExp(`^(.{2,40}?)\\s+(\\d{4}\\s*[–-]\\s*(?:\\d{4}|Present|Current|Now))$`, "i"));
      const startsNew = !buf || endsSentence(buf.text);
      if (emp && startsNew) {
        flushBullet();
        curEmployer = { id: `EMP-${initials(emp[1])}`, name: emp[1].trim(), dates: emp[2].replace(/\s*[–-]\s*/, " – "), roles: [] };
        employers.push(curEmployer);
        curRole = null;
        continue;
      }
      const roleM = text.match(/^([^·]{2,60}) · (.{2,120})$/);
      if (roleM && startsNew && !endsSentence(text)) {
        flushBullet();
        if (!curEmployer) {
          curEmployer = { id: "EMP-1", name: "Experience", dates: "", roles: [] };
          employers.push(curEmployer);
          warnings.push("Role found before any employer line.");
        }
        const dm = roleM[2].match(/,\s*(\d{4}(?:\s*[–-]\s*\d{4})?)$/);
        curRole = {
          id: `ROLE-${initials(roleM[1])}`,
          unit: roleM[1].trim(),
          title: dm ? roleM[2].slice(0, dm.index).trim() : roleM[2].trim(),
          dates: dm?.[1],
          bullets: [],
        };
        curEmployer.roles.push(curRole);
        continue;
      }
      if (!curRole) {
        warnings.push(`Unassigned experience line skipped: "${text.slice(0, 60)}"`);
        continue;
      }
      if (buf && !endsSentence(buf.text) && !lines[i].bullet) buf.text += " " + text;
      else {
        flushBullet();
        buf = { text, page };
      }
      continue;
    }

    if (section === "earlier") {
      const m = text.match(/^(.+?) · (.+?),\s*(\d{4}(?:\s*[–-]\s*\d{4})?)\s*[—–-]\s*(.*)$/);
      if (m) {
        flushEarlier();
        earlierBuf = { company: m[1].trim(), title: m[2].trim(), dates: m[3], text: m[4].trim(), page };
      } else if (earlierBuf) earlierBuf.text += " " + text;
      else warnings.push(`Unparsed earlier-experience line: "${text.slice(0, 60)}"`);
      continue;
    }

    if (section === "skills") {
      const sp = /^[a-z(]/.test(text) || !/\s/.test(text) ? null : splitSkillLabel(text);
      if (sp) {
        flushSkill();
        skillBuf = { label: sp.label, text: sp.rest, page };
      } else if (skillBuf) skillBuf.text += " " + text;
      else warnings.push(`Unparsed skills line: "${text.slice(0, 60)}"`);
      continue;
    }

    if (section === "recognition" || section === "education") {
      const b = (blockText[section] ??= { text: "", page });
      b.text = (b.text + " " + text).trim();
    }
  }
  flushBullet();
  flushEarlier();
  flushSkill();

  if (blockText.recognition)
    blockText.recognition.text.split(" · ").forEach((t, k) => recognition.push(fact(`REC-${k + 1}`, t.trim(), blockText.recognition.page, "Recognition")));
  if (blockText.education)
    blockText.education.text.split(" · ").forEach((t, k) => education.push(fact(`EDU-${k + 1}`, t.trim(), blockText.education.page, "Education")));

  // Disambiguate duplicate ids.
  const seen = new Map<string, number>();
  const uniq = (f: { id: string }) => {
    const c = seen.get(f.id) ?? 0;
    seen.set(f.id, c + 1);
    if (c) f.id = `${f.id}-${c + 1}`;
  };
  [summary, ...employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)), ...earlier.map((e) => e.fact), ...skills.map((s) => s.fact), ...recognition, ...education].forEach(uniq);

  if (!employers.length) warnings.push("No employers were detected — check that the resume text extracted correctly.");
  return { contact, summary, employers, earlierLabel, earlier, skills, recognition, education, additions: [], extractionWarnings: warnings };
}

/** Iterate over every fact in a profile/resume. */
export function allFacts(p: Pick<MasterProfile, "summary" | "employers" | "earlier" | "skills" | "recognition" | "education"> & { additions?: Fact[] }): Fact[] {
  return [
    p.summary,
    ...p.employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)),
    ...p.earlier.map((e) => e.fact),
    ...p.skills.map((s) => s.fact),
    ...p.recognition,
    ...p.education,
    ...(p.additions ?? []),
  ];
}
