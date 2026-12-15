import { handle, ok } from "@/lib/api";
import { listCalendars } from "@/lib/mail/calendar";
import { getInterviewCalendar, setInterviewCalendar } from "@/lib/mail/calendar-pref";

export const GET = handle(async () => ok({ calendars: await listCalendars(), selected: await getInterviewCalendar() }));

export const POST = handle(async (req: Request) => {
  const { name } = (await req.json()) as { name?: string };
  if (typeof name !== "string") throw new Error("Pick a calendar.");
  if (name && !(await listCalendars()).includes(name)) throw new Error(`"${name.trim()}" isn't a calendar you can add events to.`);
  await setInterviewCalendar(name);
  return ok({ message: name ? `Interviews will go to ${name.trim()}.` : "Interviews will go to your first calendar." });
});
