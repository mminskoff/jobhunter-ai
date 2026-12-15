/* Which calendar interviews go to: chosen in Settings, else JOBHUNTER_CALENDAR, else the first writable one. */
import { prisma } from "../db";

const KEY = "mail.calendar";

export async function getInterviewCalendar(): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  return row?.value ?? process.env.JOBHUNTER_CALENDAR ?? "";
}

export async function setInterviewCalendar(name: string): Promise<void> {
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: name }, update: { value: name } });
}
