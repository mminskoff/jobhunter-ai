import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { handle, ok } from "@/lib/api";
import { practiceFeedback } from "@/lib/practice/feedback";
import { previewOn } from "@/lib/preview";
import { llmConfigured } from "@/lib/settings";
import { BudgetBlocked } from "@/lib/spend";
import { describeLlmError } from "@/lib/tailor/llm";

export const maxDuration = 90;
const Body = z.object({ jobId: z.string().min(1).max(60), question: z.string().trim().min(1).max(500), answer: z.string().trim().min(20, "Say or type a little more first, then ask for pointers.").max(6000, "That answer is too long. Try to keep it under 3 minutes.") });

/** AI pointers on one practice answer (paid). Takes words only. */
export const POST = handle(async (req: Request) => {
  if (!previewOn()) return ok({ error: "Not available." }, 404);
  const body = Body.safeParse(await req.json());
  if (!body.success) throw new Error(body.error.issues[0].message);
  if (!llmConfigured()) throw new Error("AI pointers are off in this copy. The free check still works.");
  try {
    return ok(await practiceFeedback(body.data));
  } catch (e) {
    if (e instanceof BudgetBlocked) throw new Error(`${e.message} The free check still works.`);
    if (e instanceof Anthropic.APIError) { console.error("[practice]", describeLlmError(e)); throw new Error("I couldn't reach the AI just now. Your answer is still here, so try again in a minute."); }
    throw e;
  }
});
