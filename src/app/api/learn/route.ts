import { z } from "zod";
import { handle, ok } from "@/lib/api";
import { setSkill } from "@/lib/learn/state";
import { previewOn } from "@/lib/preview";

const Body = z.object({ skill: z.string().min(1).max(40), state: z.enum(["new", "learning", "known"]), first: z.boolean().optional() });

/** Saves what they said about one skill. It never changes the resume. */
export const POST = handle(async (req: Request) => {
  if (!previewOn()) return ok({ error: "Not available." }, 404);
  const body = Body.safeParse(await req.json());
  if (!body.success) throw new Error("That didn't work. Reload the page and try again.");
  await setSkill(body.data.skill, body.data.state, body.data.first);
  return ok({ ok: true });
});
