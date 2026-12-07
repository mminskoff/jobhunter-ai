/* Cover letter drafts built only from verified resume facts, checked with the same validator as tailored resumes.
   Every paragraph cites the facts it uses; the opening and closing may also cite the job posting ("JOB"). */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Job } from "@prisma/client";
import { prisma } from "./db";
import { llmConfigured } from "./settings";
import { allFacts } from "./profile/parse";
import { getProfile } from "./profile/store";
import { analyzeJob, relevance, verifiedProfileText } from "./tailor/tailor";
import { checkClaim, hasBlocking } from "./tailor/validate";
import { describeLlmError, llmModel } from "./tailor/llm";
import { BudgetBlocked, assertBudget, recordUsage } from "./spend";
import type { ClaimIssue, Fact, MasterProfile } from "./types";

export const LetterSchema = z.object({
  paragraphs: z.array(z.object({ kind: z.enum(["opening", "evidence", "closing"]), text: z.string(), sourceFactIds: z.array(z.string()) })),
});
export type LetterParagraph = z.infer<typeof LetterSchema>["paragraphs"][number];
export type CheckedParagraph = LetterParagraph & { issues: ClaimIssue[] };

const SYSTEM = `You draft a short cover letter for a product designer, under strict truthfulness rules.
- Use ONLY the verified resume facts and the job posting you are given. Never add skills, tools, employers, titles, dates, numbers, or outcomes that are not in the cited facts.
- Keep numbers exactly as written in their source. Don't upgrade ownership (partnered stays partnered; contributed is not led).
- 3–4 paragraphs, under 300 words total. Plain, specific, confident; no clichés ("I am excited to apply", "passionate", "rockstar").
- Paragraph kinds: one "opening" (why this role, using only what the posting says, may cite "JOB"), one or two "evidence" (what the candidate has done that fits; cite the resume fact IDs used), one "closing" (short; may cite "JOB").
- Every paragraph lists the IDs it relies on in sourceFactIds. Use "JOB" for anything taken from the posting.
- No greeting line and no signature; the app adds those.`;

/** Facts the letter may cite: verified resume facts plus the job posting itself (as "JOB"). */
export function letterFacts(profile: MasterProfile, job: Pick<Job, "companyName" | "title" | "description">): Map<string, Fact> {
  const facts = new Map(allFacts(profile).map((f) => [f.id, f]));
  facts.set("JOB", { id: "JOB", text: `${job.companyName} ${job.title}\n${job.description}`, sourceRef: "job posting", status: "verified" });
  return facts;
}

/** Checks each paragraph: evidence must cite resume facts; opening/closing may cite the posting too. */
export function checkLetter(paragraphs: LetterParagraph[], profile: MasterProfile, job: Pick<Job, "companyName" | "title" | "description">): CheckedParagraph[] {
  const facts = letterFacts(profile, job);
  const profileText = `${verifiedProfileText(profile)}\n${job.companyName} ${job.title}`;
  return paragraphs.map((p) => {
    const issues = checkClaim({ text: p.text, sourceFactIds: p.sourceFactIds, facts, profileText });
    if (p.kind === "evidence" && !p.sourceFactIds.some((id) => id !== "JOB"))
      issues.push({ severity: "block", message: "An experience paragraph must cite at least one resume fact." });
    return { ...p, issues };
  });
}

const greet = (company: string) => `Dear ${company} hiring team,`;

/** Free fallback: an opening and closing built from the posting, with your most relevant bullets quoted as written. */
export function deterministicLetter(profile: MasterProfile, job: Job): LetterParagraph[] {
  const analysis = analyzeJob(job, profile);
  const bullets = profile.employers.flatMap((e) =>
    e.roles.flatMap((r) => r.bullets.filter((b) => b.status === "verified" || b.status === "user_confirmed").map((b) => ({ b, employer: e.name }))),
  );
  const top = bullets.map((x) => ({ ...x, score: relevance(x.b.text, analysis) })).sort((a, b) => b.score - a.score).slice(0, 3);
  const paragraphs: LetterParagraph[] = [
    { kind: "opening", text: `I'm applying for the ${job.title} role at ${job.companyName}.`, sourceFactIds: ["JOB"] },
  ];
  for (const t of top) paragraphs.push({ kind: "evidence", text: `At ${t.employer}: ${t.b.text.replace(/\*\*/g, "")}`, sourceFactIds: [t.b.id] });
  paragraphs.push({ kind: "closing", text: `I'd welcome the chance to talk about how this experience fits the ${job.title} role.`, sourceFactIds: ["JOB"] });
  return paragraphs;
}

export function letterText(paragraphs: { text: string }[], company: string, name: string): string {
  return [greet(company), "", ...paragraphs.flatMap((p) => [p.text.replace(/\*\*/g, ""), ""]), "Best regards,", name].join("\n");
}

export interface StoredLetter {
  text: string;
  paragraphs: CheckedParagraph[];
  method: "llm" | "deterministic";
  model: string | null;
  note?: string;
  edited: boolean;
  updatedAt: Date;
}

export async function draftCoverLetter(jobId: string): Promise<StoredLetter> {
  const [job, profile] = await Promise.all([prisma.job.findUnique({ where: { id: jobId } }), getProfile()]);
  if (!job) throw new Error("Job not found.");
  if (!profile) throw new Error("Import your resume first (Resume Studio).");
  if (job.description.length < 80) throw new Error("This job has no description yet. Paste it on the job page first.");

  let paragraphs: LetterParagraph[] | null = null;
  let method: "llm" | "deterministic" = "deterministic";
  let model: string | null = null;
  let note: string | undefined;
  if (llmConfigured()) {
    try {
      await assertBudget("coverLetter");
      model = llmModel();
      const facts = allFacts(profile).filter((f) => f.status === "verified" || f.status === "user_confirmed").map((f) => `${f.id} | ${f.text}`).join("\n");
      const res = await new Anthropic().messages.parse({
        model,
        max_tokens: 4000,
        system: SYSTEM,
        output_config: { effort: "low", format: zodOutputFormat(LetterSchema) },
        messages: [{ role: "user", content: `CANDIDATE: ${profile.contact.name}\n\nJOB POSTING (cite as JOB):\n${job.companyName} — ${job.title}\n${job.description.slice(0, 30000)}\n\nVERIFIED RESUME FACTS (id | text):\n${facts}\n\nWrite the cover letter paragraphs.` }],
      });
      await recordUsage("coverLetter", model, res.usage, jobId);
      if (res.stop_reason !== "refusal" && res.parsed_output?.paragraphs.length) {
        paragraphs = res.parsed_output.paragraphs;
        method = "llm";
      }
    } catch (e) {
      note = `${e instanceof BudgetBlocked ? e.message : describeLlmError(e)} Used the free template instead.`;
      model = null;
    }
  }
  if (!paragraphs) paragraphs = deterministicLetter(profile, job);
  const checked = checkLetter(paragraphs, profile, job);
  const text = letterText(checked, job.companyName, profile.contact.name);
  const row = await prisma.coverLetter.upsert({
    where: { jobId },
    create: { jobId, text, validation: JSON.stringify({ paragraphs: checked, note, edited: false }), method, model },
    update: { text, validation: JSON.stringify({ paragraphs: checked, note, edited: false }), method, model },
  });
  return { text, paragraphs: checked, method, model, note, edited: false, updatedAt: row.updatedAt };
}

export async function saveCoverLetterEdit(jobId: string, text: string): Promise<void> {
  const row = await prisma.coverLetter.findUnique({ where: { jobId } });
  if (!row) throw new Error("Draft a cover letter first.");
  const v = JSON.parse(row.validation);
  await prisma.coverLetter.update({ where: { jobId }, data: { text, validation: JSON.stringify({ ...v, edited: true }) } });
}

export async function getCoverLetter(jobId: string): Promise<StoredLetter | null> {
  const row = await prisma.coverLetter.findUnique({ where: { jobId } });
  if (!row) return null;
  const v = JSON.parse(row.validation) as { paragraphs: CheckedParagraph[]; note?: string; edited?: boolean };
  return { text: row.text, paragraphs: v.paragraphs, method: row.method as "llm" | "deterministic", model: row.model, note: v.note, edited: Boolean(v.edited), updatedAt: row.updatedAt };
}

export const letterProblems = (l: StoredLetter) => l.paragraphs.flatMap((p) => p.issues.filter((i) => i.severity === "block").map((i) => i.message));
export { hasBlocking };
