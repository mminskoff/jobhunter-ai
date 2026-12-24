import { z } from "zod";
import { writeQuestions } from "@/lib/practice/interview";
import { practiceRoute } from "@/lib/practice/route";

export const maxDuration = 30;
const Body = z.object({ jobId: z.string().min(1).max(60), recent: z.array(z.string().max(500)).max(20).default([]) });

/** Questions for one mock interview, written from the job posting (paid). */
export const POST = practiceRoute(Body, (b) => writeQuestions({ jobId: b.jobId, recent: b.recent }));
