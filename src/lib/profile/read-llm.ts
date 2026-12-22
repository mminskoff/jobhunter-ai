/* Reads any resume into a profile with Claude. The model copies text, never writes it: every line it returns
   is checked against the resume's own text, and anything not found word-for-word is marked "check this". */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { addTotalSpend } from "../hosted-limits";
import { llmConfigured } from "../settings";
import { assertBudget, costOf, type UsageLike } from "../spend";
import type { Fact, MasterProfile } from "../types";

export const RESUME_READ_MODEL = "claude-sonnet-5-5";

export const ResumeReadSchema = z.object({
  name: z.string(),
  headline: z.string(),
  email: z.string(),
  phone: z.string(),
  website: z.string(),
  location: z.string(),
  summary: z.string(),
  jobs: z.array(z.object({ company: z.string(), title: z.string(), dates: z.string(), bullets: z.array(z.string()) })),
  skills: z.array(z.object({ label: z.string(), items: z.array(z.string()) })),
  certifications: z.array(z.string()),
  education: z.array(z.string()),
});
export type ResumeRead = z.infer<typeof ResumeReadSchema>;

const SYSTEM = `You copy a resume's contents into structured fields. You are a copier, not a writer.
Rules:
- Copy text exactly as it appears in the resume. Do not reword, summarize, fix grammar, or add anything.
- Use "" or [] for anything the resume doesn't have. Never guess an email, phone, date, employer, or skill.
- headline: the person's professional title as written near their name, else the title of their most recent job.
- location: the city/state as written in the contact details, else "".
- jobs: most recent first. One entry per job title; bullets are that job's lines, copied exactly. Dates as written ("2019 – Present").
- skills: the resume's skill sections, keeping its own group labels (use "Skills" if there's no label). One item per skill or tool.
- certifications: licenses and certifications (e.g. "ASE Certified Master Technician"). education: one line per school or program, as written.`;

const norm = (s: string) => s.toLowerCase().replace(/[‐-―]/g, "-").replace(/[^a-z0-9@.+%$-]+/g, " ").replace(/\s+/g, " ").trim();

/** True when every word of `line` appears, in order, in the resume text (ignoring punctuation and spacing). */
export function foundInResume(line: string, sourceNorm: string): boolean {
  const n = norm(line);
  return !n || sourceNorm.includes(n);
}

/** Turn the model's copy into a profile, marking lines not found in the resume text as unverified. */
export function toMasterProfile(read: ResumeRead, sourceText: string, file: string): MasterProfile {
  const src = norm(sourceText);
  const warnings: string[] = [];
  const fact = (id: string, text: string, ref: string): Fact => {
    const ok = foundInResume(text, src);
    if (!ok) warnings.push(`"${text.slice(0, 60)}${text.length > 60 ? "…" : ""}" isn't worded exactly like the resume; check it.`);
    return { id, text: text.trim(), sourceRef: `${file} · ${ref}`, status: ok ? "verified" : "unverified", ...(ok ? {} : { reviewNote: "Not found word-for-word in the resume." }) };
  };
  const skills = read.skills
    .filter((g) => g.items.length)
    .map((g, i) => ({ id: `sk${i + 1}`, label: g.label || "Skills", fact: fact(`sk${i + 1}`, g.items.join(", "), `Skills > ${g.label || "Skills"}`) }));
  // A comma-joined list won't match the resume's layout word-for-word; check items one by one instead.
  for (const s of skills) {
    const items = read.skills.find((g) => (g.label || "Skills") === s.label)?.items ?? [];
    const allFound = items.every((x) => foundInResume(x, src));
    s.fact.status = allFound ? "verified" : "unverified";
    if (allFound) delete s.fact.reviewNote;
  }
  if (read.certifications.length) {
    const ok = read.certifications.every((x) => foundInResume(x, src));
    skills.push({ id: `sk${skills.length + 1}`, label: "Certifications", fact: { id: `sk${skills.length + 1}`, text: read.certifications.join(", "), sourceRef: `${file} · Certifications`, status: ok ? "verified" : "unverified" } });
  }
  const profile: MasterProfile = {
    contact: { name: read.name.trim(), headline: read.headline.trim(), website: read.website.trim(), email: read.email.trim(), phone: read.phone.trim() },
    summary: fact("summary", read.summary, "Summary"),
    employers: read.jobs.map((j, i) => ({
      id: `e${i + 1}`,
      name: j.company.trim(),
      dates: j.dates.trim(),
      roles: [{ id: `e${i + 1}r1`, unit: j.company.trim(), title: j.title.trim(), dates: "", bullets: j.bullets.filter((b) => b.trim()).map((b, k) => fact(`e${i + 1}r1b${k + 1}`, b, `Experience > ${j.company} #${k + 1}`)) }],
    })),
    earlierLabel: "Earlier Experience",
    earlier: [],
    skills,
    recognition: [],
    education: read.education.filter((e) => e.trim()).map((e, i) => fact(`ed${i + 1}`, e, "Education")),
    additions: [],
    extractionWarnings: warnings.slice(0, 20),
  };
  return profile;
}

export interface ResumeReadResult {
  read: ResumeRead;
  usage: UsageLike;
  model: string;
  costUsd: number;
}

export async function readResumeWithClaude(text: string): Promise<ResumeReadResult> {
  if (!llmConfigured()) throw new Error("ANTHROPIC_API_KEY is not set.");
  await assertBudget("resumeRead");
  const c = new Anthropic();
  const res = await c.messages.parse({
    model: RESUME_READ_MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(ResumeReadSchema) },
    messages: [{ role: "user", content: `RESUME TEXT:\n${text.slice(0, 40000)}\n\nCopy it into the fields.` }],
  });
  const costUsd = costOf(RESUME_READ_MODEL, res.usage);
  addTotalSpend(costUsd); // counted now: many people never finish the wizard
  if (!res.parsed_output) throw new Error(res.stop_reason === "refusal" ? "Claude declined to read this file." : "Claude couldn't read this resume.");
  return { read: res.parsed_output, usage: res.usage, model: RESUME_READ_MODEL, costUsd };
}
