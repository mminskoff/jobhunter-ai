/* The jobs behind a list, without the long posting text, so counting and hiding repeats stays quick. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { buildJobOrder, parseFilters } from "./filter";

const ROW = {
  id: true, title: true, companyName: true, location: true, remoteType: true, seniority: true, listingStatus: true, matchScore: true,
  salaryMin: true, salaryMax: true, payPeriod: true, currency: true, discoveredAt: true,
  application: { select: { status: true, appliedAt: true, flagged: true, notes: true } },
} satisfies Prisma.JobSelect;

export type JobRow = Prisma.JobGetPayload<{ select: typeof ROW }>;

/** Every matching post, repeats included. Best match first unless told otherwise. */
export const listJobs = (where: Prisma.JobWhereInput, orderBy = buildJobOrder(parseFilters({}))): Promise<JobRow[]> =>
  prisma.job.findMany({ where, orderBy, select: ROW });
