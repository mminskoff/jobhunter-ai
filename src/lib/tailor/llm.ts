/* Optional LLM layer (Anthropic). Everything here degrades gracefully when no key is configured. */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { llmConfigured } from "../settings";

export const DEFAULT_MODEL = "claude-opus-5-5";
export const llmModel = () => (process.env.LLM_MODEL && process.env.LLM_MODEL.trim()) || DEFAULT_MODEL;

export class LlmUnavailable extends Error {}

// USD per million tokens (platform.claude.com pricing, Dec 2026). Used only for the cost log line.
const PRICES: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
};

/** Logs token usage and an estimated cost for one API call to the server console. */
function logUsage(step: string, model: string, usage: { input_tokens: number; output_tokens: number }) {
  const p = PRICES[model];
  const cost = p ? (usage.input_tokens * p.in + usage.output_tokens * p.out) / 1e6 : null;
  console.info(`[llm] ${step} ${model}: ${usage.input_tokens} in / ${usage.output_tokens} out${cost !== null ? ` ≈ $${cost.toFixed(4)}` : ""}`);
}

function client() {
  if (!llmConfigured()) throw new LlmUnavailable("ANTHROPIC_API_KEY is not set — using deterministic fallback.");
  return new Anthropic();
}

export function describeLlmError(e: unknown): string {
  if (e instanceof LlmUnavailable) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "LLM authentication failed — check ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.RateLimitError) return "LLM rate limit reached — try again shortly.";
  if (e instanceof Anthropic.APIError) return `LLM API error ${e.status}: ${e.message}`;
  return `LLM call failed: ${(e as Error).message}`;
}

export const TailorSchema = z.object({
  summary: z.object({ text: z.string(), sourceFactIds: z.array(z.string()), rationale: z.string() }).nullable(),
  bulletRewrites: z.array(
    z.object({ factId: z.string(), text: z.string(), sourceFactIds: z.array(z.string()), rationale: z.string() }),
  ),
  roleBulletOrder: z.array(z.object({ roleId: z.string(), factIds: z.array(z.string()) })),
  skillGroupOrder: z.array(z.string()),
  notes: z.array(z.string()),
});
export type TailorLlmOutput = z.infer<typeof TailorSchema>;

const SYSTEM = `You tailor a designer's resume to a specific job, under strict truthfulness rules.
Rules:
- Use ONLY facts given to you. Never add skills, tools, technologies, employers, titles, dates, responsibilities, or metrics that are not in the cited facts.
- Keep every metric exactly as written in its source (same numbers, same units, same qualifiers like "estimated" or "~").
- Do not inflate ownership: keep verbs like "partnered", "used by", "set" as they are; do not turn team work into solo work; do not imply engineering implementation where the source describes design work.
- Each rewritten bullet must cite the fact IDs it is based on (normally just the fact it replaces). A summary may cite several facts.
- Rewrite only when it makes a bullet clearly more relevant to the job; otherwise leave it out of bulletRewrites. Keep rewrites about the same length as the original (the resume must stay two pages).
- You may wrap the key metric phrase of a bullet in **double asterisks** for bold, as the original resume does.
- Order bullets within each role by relevance to the job; order skill groups by relevance. Use the exact IDs provided.`;

export async function llmTailor(input: { jobText: string; analysis: string; facts: string }): Promise<{ out: TailorLlmOutput; model: string }> {
  const c = client();
  const model = llmModel();
  const res = await c.messages.parse({
    model,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: "medium", format: zodOutputFormat(TailorSchema) },
    messages: [
      {
        role: "user",
        content: `JOB POSTING:\n${input.jobText}\n\nJOB ANALYSIS (deterministic):\n${input.analysis}\n\nVERIFIED RESUME FACTS (id | location | text):\n${input.facts}\n\nReturn the tailoring plan.`,
      },
    ],
  });
  logUsage("tailor", model, res.usage);
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (!res.parsed_output) throw new Error("The model returned output that did not match the schema.");
  return { out: res.parsed_output, model };
}

const Check = z.object({ ok: z.boolean(), note: z.string() });
export const JudgeSchema = z.object({
  verdicts: z.array(
    z.object({
      id: z.string(),
      supported: Check,
      rightRole: Check,
      metricsExact: Check,
      noInflation: Check,
      meaningKept: Check,
      verdict: z.enum(["safe", "check", "unsafe"]),
      jobFit: z.number(),
      summary: z.string(),
    }),
  ),
});
export type JudgeVerdict = z.infer<typeof JudgeSchema>["verdicts"][number];

export type JudgeItem = {
  id: string;
  location: string;
  original: string;
  proposed: string;
  sources: { id: string; from: string; text: string }[];
};

const JUDGE_SYSTEM = `You review AI rewrites of a designer's resume before the candidate sends it. The candidate wants to know which rewrites they can trust without reading closely, so be strict: calling a bad rewrite "safe" is far worse than asking them to check a good one.

Each change gives: where it sits in the resume, the original text, the proposed text, and every cited source fact with the employer and role it came from. Judge five trust criteria. Set ok=false when the criterion is violated and quote the offending words in note; note may be "" when ok.

1. supported: every assertion (skills, tools, scope, audiences, outcomes, numbers) appears in the cited sources. Rewording and dropping detail are fine; adding is not.
2. rightRole: every accomplishment stays attached to the employer, role, team or product it came from. A sentence about one team or product must not absorb work that a source credits to a different role (for example, adding another team's accessibility work to a design system's description). Combining facts from different roles so one role appears to have done the other's work fails.
3. metricsExact: every number, range, unit and qualifier (~, +, "estimated", per month, per year) matches its source and stays attached to the same outcome.
4. noInflation: ownership, seniority and scope are not upgraded (partnered → led, contributed → owned, team → solo, "used by 100+" → "across the company", designed → engineered or built).
5. meaningKept: a reader learns the same facts as from the source; no qualifier or condition that limits the claim is dropped.

verdict: "unsafe" if any criterion fails; "check" if all pass but anything is ambiguous or implies something the sources do not state; "safe" only when you would stake the candidate's credibility on it.
jobFit (1-5): how much the change makes the resume more relevant to the job. This is quality, not trust. 1 = no gain or worse, 3 = modest, 5 = clearly stronger for this posting.
summary: one plain sentence on what the change does.
Return one verdict per change id.`;

export const judgeModel = () => (process.env.JUDGE_MODEL && process.env.JUDGE_MODEL.trim()) || llmModel();

/** Trust review of proposed rewrites against their sources (the "LLM as judge"). */
export async function llmJudgeChanges(items: JudgeItem[], jobBrief: string): Promise<{ verdicts: Map<string, JudgeVerdict>; model: string }> {
  const model = judgeModel();
  if (!items.length) return { verdicts: new Map(), model };
  const c = client();
  const res = await c.messages.parse({
    model,
    max_tokens: 12000,
    system: JUDGE_SYSTEM,
    output_config: { effort: "medium", format: zodOutputFormat(JudgeSchema) },
    messages: [{ role: "user", content: `JOB: ${jobBrief}\n\nCHANGES:\n${JSON.stringify(items, null, 1)}` }],
  });
  logUsage("judge", model, res.usage);
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Judge returned no usable verdicts.");
  return { verdicts: new Map(res.parsed_output.verdicts.map((v) => [v.id, v])), model };
}
