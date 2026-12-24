import { z } from "zod";
import { reviewInterview } from "@/lib/practice/interview";
import { practiceRoute } from "@/lib/practice/route";

export const maxDuration = 90;
const said = z.string().trim().max(8000);
const Body = z.object({ jobId: z.string().min(1).max(60), turns: z.array(z.object({ question: z.string().trim().min(1).max(500), shows: z.string().trim().max(300).optional(), answer: said.min(1), followUp: z.string().trim().max(500).optional(), followUpAnswer: said.optional() })).min(1).max(6) });

/** Pointers on a whole mock interview (paid). Takes words only. */
export const POST = practiceRoute(Body, (b) => reviewInterview(b));
