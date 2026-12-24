import { z } from "zod";
import { followUp } from "@/lib/practice/interview";
import { practiceRoute } from "@/lib/practice/route";

export const maxDuration = 30;
const Body = z.object({ jobId: z.string().min(1).max(60), question: z.string().trim().min(1).max(500), answer: z.string().trim().min(1).max(8000) });

/** One follow-up question in a mock interview (paid). Takes words only. */
export const POST = practiceRoute(Body, (b) => followUp(b));
