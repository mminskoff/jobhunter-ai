import { handle, ok } from "@/lib/api";
import { getSettings, saveSettings, type BudgetPrefs } from "@/lib/settings";
import { spendSummary } from "@/lib/spend";

export const GET = handle(async () => ok(await spendSummary()));

/** Saves only the spend cap and pause switches (no rescoring). */
export const PUT = handle(async (req: Request) => {
  const b = (await req.json()) as Partial<BudgetPrefs>;
  const s = await getSettings();
  const cap = b.monthlyCapUsd ?? s.budget.monthlyCapUsd;
  if (typeof cap !== "number" || !Number.isFinite(cap) || cap < 0) throw new Error("The monthly cap must be a number of dollars, 0 or more (0 = no cap).");
  await saveSettings({ ...s, budget: { monthlyCapUsd: cap, paused: { ...s.budget.paused, ...(b.paused ?? {}) } } });
  return ok(await spendSummary());
});
