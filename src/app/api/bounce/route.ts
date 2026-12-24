import { z } from "zod";
import { handle, ok } from "@/lib/api";
import { askBounce, bounceError, runAction } from "@/lib/bounce/agent";
import { ChangeInput, UndoInput, apply, suggest, undo } from "@/lib/bounce/changes";
import { llmConfigured } from "@/lib/settings";

const Body = z.union([
  z.object({ action: z.enum(["today", "matches", "applications", "job"]), id: z.string().max(60).optional() }),
  z.object({ suggest: ChangeInput }), // a button in the canvas: shows the card
  z.object({ accept: ChangeInput }), // they pressed yes
  z.object({ takeBack: UndoInput }),
  z.object({
    question: z.string().trim().min(1).max(1000),
    history: z.array(z.object({ from: z.enum(["you", "bounce"]), text: z.string().min(1).max(4000) })).max(10).default([]),
    showing: z.string().max(3000).optional(),
    cards: z.string().max(1500).optional(),
  }),
]);

/** The helper. Buttons send an action (free); typed questions use AI.
    Only a button press sends "accept", so the AI can't change anything on its own. */
export const POST = handle(async (req: Request) => {
  if (process.env.JOBHUNTER_BOUNCE !== "1") return ok({ error: "Not available." }, 404);
  const body = Body.safeParse(await req.json());
  if (!body.success) throw new Error("Bounce couldn't read that. Try a shorter question.");
  if ("action" in body.data) return ok(await runAction(body.data.action, body.data.id));
  if ("suggest" in body.data) return ok(await suggest(body.data.suggest));
  if ("takeBack" in body.data) return ok(await undo(body.data.takeBack));
  if ("accept" in body.data) {
    const c = body.data.accept;
    if (c.do === "prep" || c.do === "resume") throw new Error("That one runs from the job page.");
    return ok(await apply(c));
  }
  if (!llmConfigured()) throw new Error(bounceError(null));
  try {
    return ok(await askBounce(body.data));
  } catch (e) {
    throw new Error(bounceError(e));
  }
});
