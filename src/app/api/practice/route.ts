import { z } from "zod";
import { practiceFeedback } from "@/lib/practice/feedback";
import { practiceRoute } from "@/lib/practice/route";

export const maxDuration = 90;
const Body = z.object({ jobId: z.string().min(1).max(60).optional(), skill: z.string().min(1).max(40).optional(), question: z.string().trim().min(1).max(500), answer: z.string().trim().min(20, "Say or type a little more first, then ask for pointers.").max(6000, "That answer is too long. Try to keep it under 3 minutes.") })
  .refine((b) => Boolean(b.jobId) !== Boolean(b.skill), "Go back and choose what to practice.");

/** AI pointers on one practice answer (paid). Takes words only. */
export const POST = practiceRoute(Body, (b) => practiceFeedback(b));
