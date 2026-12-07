import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { refreshCompany } from "@/lib/scout/refresh";

const KEY = "bulkRefresh";

async function setState(v: object) {
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(v) }, update: { value: JSON.stringify(v) } });
}

/** Starts a polite sequential refresh in the background; poll with GET. */
export const POST = handle(async (req: Request) => {
  const { tierMax } = (await req.json().catch(() => ({}))) as { tierMax?: number };
  const cur = await prisma.setting.findUnique({ where: { key: KEY } });
  if (cur && JSON.parse(cur.value).running && Date.now() - JSON.parse(cur.value).startedAt < 30 * 60 * 1000) return ok(JSON.parse(cur.value));
  const companies = await prisma.company.findMany({
    where: { atsProvider: { in: ["greenhouse", "lever", "ashby"] }, atsBoardId: { not: null }, ...(tierMax ? { tier: { lte: tierMax } } : {}) },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const state = { running: true, startedAt: Date.now(), total: companies.length, done: 0, current: "", errors: 0, newJobs: 0 };
  await setState(state);
  void (async () => {
    for (const c of companies) {
      state.current = c.name;
      try {
        const r = await refreshCompany(c.id);
        if (!["verified", "verified_no_matches"].includes(r.status)) state.errors++;
        state.newJobs += r.created ?? 0;
      } catch {
        state.errors++;
      }
      state.done++;
      await setState(state);
    }
    state.running = false;
    state.current = "";
    await setState(state);
  })();
  return ok(state, 202);
});

export const GET = handle(async () => {
  const cur = await prisma.setting.findUnique({ where: { key: KEY } });
  return ok(cur ? JSON.parse(cur.value) : { running: false });
});
