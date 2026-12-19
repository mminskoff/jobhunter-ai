import { handle, ok } from "@/lib/api";
import { hostedMode, setActiveProfile } from "@/lib/profiles/registry";

/** POST { id }: switch which profile the app shows (the app on your Mac only). */
export const POST = handle(async (req: Request) => {
  if (hostedMode()) throw new Error("Switching profiles isn't available here.");
  const { id } = (await req.json()) as { id?: string };
  if (!id) throw new Error("Which profile?");
  setActiveProfile(id);
  return ok({ id });
});
