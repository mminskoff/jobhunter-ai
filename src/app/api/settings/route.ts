import { handle, ok } from "@/lib/api";
import { DEFAULT_SETTINGS, getSettings, saveSettings, type AppSettings } from "@/lib/settings";
import { rescoreAll } from "@/lib/jobs/store";

export const GET = handle(async () => ok(await getSettings()));

export const PUT = handle(async (req: Request) => {
  const b = (await req.json()) as AppSettings & { reset?: boolean };
  const s = b.reset ? DEFAULT_SETTINGS : b;
  const w = Object.values(s.weights);
  if (w.some((x) => typeof x !== "number" || x < 0)) throw new Error("Weights must be non-negative numbers.");
  if (!s.roles?.families?.length) throw new Error("At least one role family is required.");
  await saveSettings(s);
  const n = await rescoreAll();
  return ok({ settings: s, rescored: n });
});
