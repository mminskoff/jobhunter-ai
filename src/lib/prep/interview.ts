/* Interview prep: researches how a company interviews product designers (Claude + web search), then
   structures the findings. Results are cached per company and only refreshed when you ask. */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { prisma } from "../db";
import { getSettings, llmConfigured } from "../settings";
import { llmModel, LlmUnavailable } from "../tailor/llm";
import { assertBudget, recordUsage } from "../spend";

export const PrepSchema = z.object({
  summary: z.string(),
  process: z.array(z.object({ stage: z.string(), detail: z.string() })),
  whatTheyLookFor: z.array(z.string()),
  likelyQuestions: z.array(z.string()),
  portfolioTips: z.array(z.string()),
  candidateReports: z.array(z.string()),
  linkUrls: z.array(z.string()),
  confidence: z.enum(["high", "medium", "low"]),
  caveat: z.string(),
});
export type InterviewPrep = z.infer<typeof PrepSchema>;
export type PrepSource = { title: string; url: string };
export type StoredPrep = { prep: InterviewPrep; sources: PrepSource[]; links: PrepSource[]; model: string; costUsd: number; updatedAt: Date };

const RESEARCH_SYSTEM = `You research how a specific company interviews senior product designers, for a candidate preparing to apply.
Search the web for: the company's own careers or design-team pages about hiring or interviewing; its design blog or design team posts; candidate reports (Glassdoor, Blind, Reddit, Medium, personal blogs); and recent news about the product and design org.
Write research notes in plain text with these headings: Company and product, Design team, Interview process, What they look for, Questions candidates report, Portfolio and presentation tips, Candidate reports.
Rules:
- Report only what your sources say. Tie each claim to its source in the notes (name the site).
- Say clearly when something is not documented. Never invent stages, questions, people, or numbers.
- If sources disagree or are older than about 2 years, say so.
- Mark general product-design interview advice as "general advice" so it isn't mistaken for company-specific facts.`;

/** Same research for any field (non-design profiles). */
const RESEARCH_SYSTEM_GENERAL = `You research how a specific employer hires for a given role, for a candidate preparing to apply.
Search the web for: the employer's own careers pages about hiring; candidate reports (Glassdoor, Indeed reviews, Reddit, forums); and recent news about the employer.
Write research notes in plain text with these headings: Employer, The team or workplace, Hiring process, What they look for, Questions candidates report, Tips, Candidate reports.
Rules:
- Report only what your sources say. Tie each claim to its source in the notes (name the site).
- Say clearly when something is not documented. Never invent stages, questions, people, pay, or numbers.
- If sources disagree or are older than about 2 years, say so.
- Mark general interview advice for this kind of role as "general advice" so it isn't mistaken for employer-specific facts.`;

const STRUCTURE_SYSTEM = `Turn research notes about a company's interviews into the requested structure.
Use only what the notes say. Keep company-specific facts separate from general advice: prefix general advice with "General: ".
Leave a list empty rather than guess. linkUrls must be copied exactly from the SOURCES list (pick the 3–8 most useful for the candidate).
confidence: high = several recent company-specific sources agree; medium = some company-specific detail; low = mostly general advice.
caveat: one sentence on what is uncertain or missing.`;

function client() {
  if (!llmConfigured()) throw new LlmUnavailable("ANTHROPIC_API_KEY is not set. Interview prep needs the API (it searches the web).");
  return new Anthropic();
}

/** Every URL the web search tool actually returned, de-duplicated. */
export function collectSources(content: Anthropic.ContentBlock[]): PrepSource[] {
  const out = new Map<string, PrepSource>();
  for (const b of content) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content) if (r.type === "web_search_result" && !out.has(r.url)) out.set(r.url, { title: r.title, url: r.url });
    }
  }
  return [...out.values()];
}

/** Keep only links the search really returned (the model may not add its own). */
export function keepKnownLinks(urls: string[], sources: PrepSource[]): PrepSource[] {
  const byUrl = new Map(sources.map((s) => [s.url, s]));
  const seen = new Set<string>();
  return urls.map((u) => byUrl.get(u.trim())).filter((s): s is PrepSource => Boolean(s) && !seen.has(s!.url) && Boolean(seen.add(s!.url)));
}

export async function researchInterviewPrep(companyName: string, roleTitle: string, jobId?: string): Promise<StoredPrep> {
  const c = client();
  const general = (await getSettings()).track.kind === "general";
  await assertBudget("interviewPrep");
  const model = llmModel();
  let cost = 0;

  // Step 1: research with web search. Server-side search can pause a long turn; send it back to continue.
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: `Company: ${companyName}\nRole the candidate is applying for: ${roleTitle}\n\nResearch how ${companyName} ${general ? `hires for this role` : "interviews product designers"} and write the notes.` },
  ];
  const allContent: Anthropic.ContentBlock[] = [];
  let notes = "";
  for (let turn = 0; turn < 4; turn++) {
    const res = await c.messages.create({
      model,
      max_tokens: 8000,
      system: general ? RESEARCH_SYSTEM_GENERAL : RESEARCH_SYSTEM,
      output_config: { effort: "low" },
      tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 6 }],
      messages,
    });
    cost += await recordUsage("interviewPrep", model, res.usage, jobId);
    allContent.push(...res.content);
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    if (res.stop_reason === "refusal") throw new Error("The model declined this research request.");
    notes = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    break;
  }
  if (!notes) throw new Error("The research step returned no notes. Try again later.");
  const sources = collectSources(allContent);

  // Step 2: structure the notes (no tools, so the output follows the schema exactly).
  const res = await c.messages.parse({
    model,
    max_tokens: 6000,
    system: STRUCTURE_SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(PrepSchema) },
    messages: [{ role: "user", content: `COMPANY: ${companyName}\nROLE: ${roleTitle}\n\nSOURCES:\n${sources.map((s) => `- ${s.title} | ${s.url}`).join("\n") || "(none)"}\n\nNOTES:\n${notes}` }],
  });
  cost += await recordUsage("interviewPrep", model, res.usage, jobId);
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Could not structure the research notes.");
  const prep = res.parsed_output;
  const links = keepKnownLinks(prep.linkUrls, sources);

  const row = await prisma.companyPrep.upsert({
    where: { companyName },
    create: { companyName, data: JSON.stringify(prep), sources: JSON.stringify(sources), model, costUsd: cost },
    update: { data: JSON.stringify(prep), sources: JSON.stringify(sources), model, costUsd: cost },
  });
  return { prep, sources, links, model, costUsd: cost, updatedAt: row.updatedAt };
}

export async function getInterviewPrep(companyName: string): Promise<StoredPrep | null> {
  const row = await prisma.companyPrep.findUnique({ where: { companyName } });
  if (!row) return null;
  const prep = JSON.parse(row.data) as InterviewPrep;
  const sources = JSON.parse(row.sources) as PrepSource[];
  return { prep, sources, links: keepKnownLinks(prep.linkUrls, sources), model: row.model, costUsd: row.costUsd, updatedAt: row.updatedAt };
}
