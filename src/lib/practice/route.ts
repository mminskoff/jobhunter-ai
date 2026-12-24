import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { handle, ok } from "../api";
import { previewOn } from "../preview";
import { llmConfigured } from "../settings";
import { BudgetBlocked } from "../spend";
import { describeLlmError } from "../tailor/llm";

/** The checks every paid practice request goes through. */
export function practiceRoute<T>(schema: z.ZodType<T>, run: (body: T) => Promise<unknown>) {
  return handle(async (req: Request) => {
    if (!previewOn()) return ok({ error: "Not available." }, 404);
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new Error(body.error.issues[0].message);
    if (!llmConfigured()) throw new Error("AI pointers are off in this copy. The free check still works.");
    try {
      return ok(await run(body.data));
    } catch (e) {
      if (e instanceof BudgetBlocked) throw new Error(`${e.message} The free check still works.`);
      if (e instanceof Anthropic.APIError) { console.error("[practice]", describeLlmError(e)); throw new Error("I couldn't reach the AI just now. Your answers are still here, so try again in a minute."); }
      throw e;
    }
  });
}
