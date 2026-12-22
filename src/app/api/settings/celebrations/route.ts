import { handle, ok } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/settings";

/** Turns the celebration animations on or off (no rescoring). */
export const PUT = handle(async (req: Request) => {
  const { on } = (await req.json()) as { on?: boolean };
  if (typeof on !== "boolean") throw new Error("Send { on: true | false }.");
  const s = await getSettings();
  await saveSettings({ ...s, celebrations: on });
  return ok({ celebrations: on });
});
