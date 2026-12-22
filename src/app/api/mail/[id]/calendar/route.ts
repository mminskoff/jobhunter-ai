import { handle, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { addToCalendar } from "@/lib/mail/calendar";
import { getInterviewCalendar } from "@/lib/mail/calendar-pref";

/** Adds the meeting from one job email to the Mac's Calendar. */
export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const e = await prisma.jobEmail.findUnique({ where: { id }, include: { job: { select: { id: true, title: true, companyName: true } } } });
  if (!e) throw new Error("Email not found.");
  if (!e.meetingStart) throw new Error("This email has no meeting time.");
  const end = e.meetingEnd ?? new Date(e.meetingStart.getTime() + 30 * 60_000);
  await addToCalendar({
    title: e.job ? `${e.job.companyName} interview: ${e.job.title}` : e.subject,
    start: e.meetingStart,
    end,
    location: e.meetingLocation,
    notes: `From ${e.fromName || e.fromAddress}: ${e.subject}${e.job ? `\n\nOpen in Sprung Back: http://127.0.0.1:3000/jobs/${e.job.id}` : ""}`,
  }, await getInterviewCalendar());
  await prisma.jobEmail.update({ where: { id }, data: { calendarStatus: "added" } });
  return ok({ message: "Added to Calendar" });
});
