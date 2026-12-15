/* Adds interviews to the Mac's Calendar app (iCal) with AppleScript. Runs only on this Mac; nothing goes to a server.
   The first time, macOS asks once whether JobHunter may control Calendar. */
import { execFile } from "node:child_process";

export interface CalendarEvent {
  title: string;
  start: Date;
  end: Date;
  location?: string | null;
  notes?: string | null;
}

const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/** AppleScript date built from parts, so it works in any macOS language or date format. */
function asDate(name: string, d: Date): string {
  return [
    `set ${name} to current date`,
    `set day of ${name} to 1`,
    `set year of ${name} to ${d.getFullYear()}`,
    `set month of ${name} to ${d.getMonth() + 1}`,
    `set day of ${name} to ${d.getDate()}`,
    `set time of ${name} to ${d.getHours() * 3600 + d.getMinutes() * 60}`,
  ].join("\n");
}

export function eventScript(e: CalendarEvent, calendarName: string): string {
  return [
    asDate("startDate", e.start),
    asDate("endDate", e.end),
    `tell application "Calendar"`,
    `  set targetCal to missing value`,
    calendarName ? `  if exists calendar ${q(calendarName)} then set targetCal to calendar ${q(calendarName)}` : "",
    `  if targetCal is missing value then`,
    `    repeat with c in calendars`,
    `      if writable of c then`,
    `        set targetCal to c`,
    `        exit repeat`,
    `      end if`,
    `    end repeat`,
    `  end if`,
    `  if (count of (events of targetCal whose summary is ${q(e.title)} and start date is startDate)) is 0 then`,
    `    make new event at end of events of targetCal with properties {summary:${q(e.title)}, start date:startDate, end date:endDate, location:${q(e.location ?? "")}, description:${q(e.notes ?? "")}}`,
    `  end if`,
    `end tell`,
  ].filter(Boolean).join("\n");
}

export function addToCalendar(e: CalendarEvent, calendarName = process.env.JOBHUNTER_CALENDAR ?? ""): Promise<void> {
  if (process.platform !== "darwin") return Promise.reject(new Error("Calendar events need macOS."));
  return new Promise((resolve, reject) =>
    execFile("osascript", ["-e", eventScript(e, calendarName)], { timeout: 30_000 }, (err, _out, stderr) =>
      err ? reject(new Error(stderr?.trim() || err.message)) : resolve(),
    ),
  );
}

/** Deletes the event JobHunter added for a meeting that was later canceled. */
export function removeFromCalendar(title: string, start: Date): Promise<void> {
  if (process.platform !== "darwin") return Promise.resolve();
  const script = [
    asDate("startDate", start),
    `tell application "Calendar"`,
    `  repeat with c in calendars`,
    `    if writable of c then delete (events of c whose summary is ${q(title)} and start date is startDate)`,
    `  end repeat`,
    `end tell`,
  ].join("\n");
  return new Promise((resolve, reject) => execFile("osascript", ["-e", script], { timeout: 30_000 }, (err, _o, stderr) => (err ? reject(new Error(stderr?.trim() || err.message)) : resolve())));
}

const run = (script: string) =>
  new Promise<string>((resolve, reject) => execFile("osascript", ["-e", script], { timeout: 30_000 }, (err, out, stderr) => (err ? reject(new Error(stderr?.trim() || err.message)) : resolve(out))));

/** Calendars you can add events to, including shared iCloud calendars you can edit. */
export async function listCalendars(): Promise<string[]> {
  if (process.platform !== "darwin") return [];
  const out = await run([
    `set out to ""`,
    `tell application "Calendar"`,
    `  repeat with c in calendars`,
    `    if writable of c then set out to out & (name of c) & linefeed`,
    `  end repeat`,
    `end tell`,
    `return out`,
  ].join("\n"));
  return out.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() && l.trim() !== "Scheduled Reminders");
}
