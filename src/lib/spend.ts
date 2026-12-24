/* API spend: every paid Claude call is logged here, totals are shown in Settings, and a monthly cap blocks new paid calls. */
import { prisma } from "./db";
import { addTotalSpend, totalAiBlock } from "./hosted-limits";
import { getSettings } from "./settings";

export type PaidFeature = "tailor" | "judge" | "interviewPrep" | "coverLetter" | "emailTriage" | "casePicks" | "resumeRead" | "bounce" | "practice";

export const FEATURE_LABELS: Record<PaidFeature, string> = {
  tailor: "Resume tailoring",
  judge: "Trust check on rewrites",
  interviewPrep: "Interview prep research",
  coverLetter: "Cover letter drafts",
  emailTriage: "Job email sorting",
  casePicks: "Case-study picks",
  resumeRead: "Reading resumes (new profiles)",
  bounce: "Bounce, the helper",
  practice: "Interview practice pointers",
};

// USD per million tokens (platform.claude.com pricing, Dec 2026). Web search is $10 per 1,000 searches.
export const PRICES: Record<string, { in: number; out: number; cacheRead: number }> = {
  "claude-opus-5-6": { in: 4, out: 20, cacheRead: 0.2 },
  "claude-sonnet-5-6": { in: 2, out: 10, cacheRead: 0.1 },
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01 },
};
export const WEB_SEARCH_USD = 0.01;

export interface UsageLike {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
}

/** Estimated USD for one response. Unknown models are priced as Opus so the cap errs on the safe side. */
export function costOf(model: string, u: UsageLike): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  return (u.input_tokens * p.in + u.output_tokens * p.out + (u.cache_read_input_tokens ?? 0) * p.cacheRead) / 1e6 + searches * WEB_SEARCH_USD;
}

export async function recordUsage(feature: PaidFeature, model: string, u: UsageLike, jobId?: string | null): Promise<number> {
  const costUsd = costOf(model, u);
  console.info(`[llm] ${feature} ${model}: ${u.input_tokens} in / ${u.output_tokens} out${u.server_tool_use?.web_search_requests ? ` / ${u.server_tool_use.web_search_requests} searches` : ""} ≈ $${costUsd.toFixed(4)}`);
  addTotalSpend(costUsd);
  try {
    await prisma.apiUsage.create({
      data: {
        feature, model, costUsd, jobId: jobId ?? null,
        inputTokens: u.input_tokens, outputTokens: u.output_tokens,
        cacheReadTokens: u.cache_read_input_tokens ?? 0,
        webSearches: u.server_tool_use?.web_search_requests ?? 0,
      },
    });
  } catch (e) {
    console.warn("[llm] could not record usage:", (e as Error).message);
  }
  return costUsd;
}

export function monthStart(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export async function spendSummary(now = new Date()) {
  const since = monthStart(now);
  const rows = await prisma.apiUsage.groupBy({ by: ["feature"], where: { at: { gte: since } }, _sum: { costUsd: true }, _count: true });
  const all = await prisma.apiUsage.aggregate({ _sum: { costUsd: true } });
  const byFeature = rows.map((r) => ({ feature: r.feature as PaidFeature, usd: r._sum.costUsd ?? 0, calls: r._count }));
  const month = byFeature.reduce((a, r) => a + r.usd, 0);
  const { budget } = await getSettings();
  return { month, allTime: all._sum.costUsd ?? 0, byFeature, cap: budget.monthlyCapUsd, paused: budget.paused };
}

export class BudgetBlocked extends Error {}

/** Throws BudgetBlocked when the feature is paused or this month's spend has reached the cap. */
export async function assertBudget(feature: PaidFeature): Promise<void> {
  const s = await spendSummary();
  if (s.paused[feature]) throw new BudgetBlocked(`${FEATURE_LABELS[feature]} is paused in Settings → API spend.`);
  if (s.cap > 0 && s.month >= s.cap) {
    throw new BudgetBlocked(`This month's API spend ($${s.month.toFixed(2)}) has reached your $${s.cap} cap. Raise it in Settings → API spend to continue.`);
  }
  const shared = totalAiBlock();
  if (shared) throw new BudgetBlocked(shared);
}

export const usd = (n: number) => (n < 0.01 && n > 0 ? "<$0.01" : `$${n.toFixed(2)}`);
