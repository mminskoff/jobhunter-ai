/* Read-only scan of your iCloud inbox for job email.
   Privacy, in order:
   1. The mailbox is opened read-only: nothing is sent, deleted, moved or marked read.
   2. Only sender and subject are read at first. A message whose headers fail the job filter is never downloaded.
   3. Only messages that pass and match a job you're tracking are stored or shown to the AI. */
import Anthropic from "@anthropic-ai/sdk";
import { hostedMode, isDefaultProfile } from "../profiles/registry";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { z } from "zod";
import { prisma } from "../db";
import { llmConfigured } from "../settings";
import { BudgetBlocked, assertBudget, recordUsage } from "../spend";
import { describeLlmError } from "../tailor/llm";
import { advanceTo, setStatus } from "../apps/tracker";
import type { ApplicationStatus } from "../types";
import { addToCalendar, removeFromCalendar } from "./calendar";
import { getInterviewCalendar } from "./calendar-pref";
import { classifyRules, isCanceled, isJobMail, isRecruiterScreen, matchJob, meetingLink, parseIcs, statusFor, zonedTime, type MailKind, type Meeting, type TrackedJob } from "./filter";

/** The iCloud account in .env belongs to the original profile; other profiles never read that inbox. */
export const mailConfigured = () => !hostedMode() && isDefaultProfile() && Boolean(process.env.ICLOUD_EMAIL?.trim() && process.env.ICLOUD_APP_PASSWORD?.trim());

const LAST_SCAN = "mail.lastScanAt";
const FIRST_SCAN_DAYS = 30;
const TRIAGE_MODEL = "claude-haiku-5-5";

export interface ScanResult {
  checked: number;
  jobMail: number;
  added: number;
  interviews: number;
  rejections: number;
  calendarAdded: number;
  notes: string[];
}

async function trackedJobs(): Promise<TrackedJob[]> {
  const apps = await prisma.application.findMany({
    where: { status: { notIn: ["Discovered", "Withdrawn"] } },
    include: { job: { select: { id: true, companyName: true, title: true, company: { select: { website: true } } } } },
  });
  return apps.map((a) => ({ id: a.job.id, companyName: a.job.companyName, title: a.job.title, website: a.job.company?.website, status: a.status }));
}

const TriageSchema = z.object({
  kind: z.enum(["interview", "rejection", "next_steps", "applied", "other"]),
  summary: z.string(),
  meeting: z.object({ date: z.string(), time: z.string(), timeZone: z.string(), durationMinutes: z.number(), location: z.string() }).nullable(),
});

const TRIAGE_SYSTEM = `You sort one email from a job search. Decide what it means for the candidate:
- interview: a call or interview is scheduled or being scheduled (including recruiter screens)
- rejection: the company is not moving forward
- next_steps: asks for availability, a take-home, portfolio, or other action
- applied: confirms an application was received
- other: anything else
summary: one plain sentence, under 25 words, saying what the email asks or tells the candidate.
meeting: only if the email states a specific date and time for the meeting. Copy them exactly as written, without converting: date "YYYY-MM-DD", time "HH:MM" (24-hour), and timeZone as the IANA name of the zone the email states (PST/PDT/Pacific → America/Los_Angeles, EST/EDT/Eastern → America/New_York, CST → America/Chicago, MST → America/Denver, UTC/GMT → UTC). If no zone is stated use America/New_York. Otherwise null. Never guess a time.`;

async function triage(subject: string, from: string, body: string, sentAt: Date, jobId: string): Promise<{ kind: MailKind; summary: string; meeting: Meeting | null } | null> {
  await assertBudget("emailTriage");
  const res = await new Anthropic().messages.parse({
    model: TRIAGE_MODEL,
    max_tokens: 600,
    system: TRIAGE_SYSTEM,
    output_config: { format: zodOutputFormat(TriageSchema) },
    messages: [{ role: "user", content: `Sent: ${sentAt.toISOString()}\nFrom: ${from}\nSubject: ${subject}\n\n${body.slice(0, 8000)}` }],
  });
  await recordUsage("emailTriage", TRIAGE_MODEL, res.usage, jobId);
  const out = res.parsed_output;
  if (!out || res.stop_reason === "refusal") return null;
  let meeting: Meeting | null = null;
  const dm = out.meeting?.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = out.meeting?.time.match(/^(\d{1,2}):(\d{2})$/);
  if (dm && tm && out.meeting) {
    const start = zonedTime(+dm[1], +dm[2], +dm[3], +tm[1], +tm[2], out.meeting.timeZone || "America/New_York");
    if (!Number.isNaN(start.getTime())) meeting = { start, end: new Date(start.getTime() + Math.max(15, Math.min(out.meeting.durationMinutes || 30, 480)) * 60_000), location: out.meeting.location || null, summary: null };
  }
  return { kind: out.kind, summary: out.summary, meeting };
}

const TEAM_INTERVIEW = /\b(portfolio (review|presentation)|panel|on-?site|hiring manager|design (lead|manager|director)|team interview|final (round|interview)|interview loop|take-home|design exercise|second (round|interview)|virtual onsite)\b/i;

/** Status to set for an email of this kind, given where the application is now. */
function targetStatus(kind: MailKind, current: string, text: string): { status: ApplicationStatus; forwardOnly: boolean } | null {
  const s = statusFor(kind);
  if (!s) return null;
  // A recruiter call, or the first call of any kind, is the recruiter screen; later ones are interviews.
  if (kind === "interview") {
    // A recruiter call, or the first call of any kind, is the recruiter screen.
    if (isRecruiterScreen(text) || ["Interested", "Resume Drafted", "Ready to Apply", "Applied", "Discovered"].includes(current)) return { status: "Recruiter Screen", forwardOnly: true };
    // Interviewing needs a clear sign of a team interview; a scheduling confirmation for the same call is not one.
    return TEAM_INTERVIEW.test(text) ? { status: "Interviewing", forwardOnly: true } : null;
  }
  return { status: s.status as ApplicationStatus, forwardOnly: s.forwardOnly };
}

export async function scanInbox(opts: { sinceDays?: number } = {}): Promise<ScanResult> {
  const sinceDays = opts.sinceDays && opts.sinceDays > 0 ? Math.min(opts.sinceDays, 365) : undefined;
  if (!mailConfigured()) throw new Error("Add ICLOUD_EMAIL and ICLOUD_APP_PASSWORD to .env first (see Settings → Job email).");
  const jobs = await trackedJobs();
  if (!jobs.length) throw new Error("Nothing to match yet. Mark at least one job Applied first.");

  const last = await prisma.setting.findUnique({ where: { key: LAST_SCAN } });
  const since = sinceDays
    ? new Date(Date.now() - sinceDays * 86_400_000)
    : last ? new Date(new Date(last.value).getTime() - 2 * 86_400_000) : new Date(Date.now() - FIRST_SCAN_DAYS * 86_400_000);
  const started = new Date();
  const result: ScanResult = { checked: 0, jobMail: 0, added: 0, interviews: 0, rejections: 0, calendarAdded: 0, notes: [] };
  const useLlm = llmConfigured();

  const client = new ImapFlow({
    host: "imap.mail.me.com",
    port: 993,
    secure: true,
    auth: { user: process.env.ICLOUD_EMAIL!.trim(), pass: process.env.ICLOUD_APP_PASSWORD!.trim() },
    logger: false,
  });
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const uids = (await client.search({ since }, { uid: true })) || [];
      result.checked = uids.length;
      if (!uids.length) return result;

      // Step 1: headers only.
      const candidates: { uid: number; messageId: string }[] = [];
      for await (const msg of client.fetch(uids, { envelope: true, uid: true }, { uid: true })) {
        const from = msg.envelope?.from?.[0];
        const header = { fromAddress: from?.address ?? "", fromName: from?.name ?? "", subject: msg.envelope?.subject ?? "" };
        const messageId = msg.envelope?.messageId ?? `uid-${msg.uid}`;
        if (isJobMail(header, jobs)) candidates.push({ uid: msg.uid, messageId });
      }
      const known = new Set((await prisma.jobEmail.findMany({ where: { messageId: { in: candidates.map((c) => c.messageId) } }, select: { messageId: true } })).map((r) => r.messageId));
      const fresh = candidates.filter((c) => !known.has(c.messageId));
      result.jobMail = candidates.length;

      // Step 2: full message, only for job mail not seen before. Never marks it read (read-only mailbox).
      for (const c of fresh) {
        const raw = await client.download(String(c.uid), undefined, { uid: true });
        if (!raw?.content) continue;
        const mail = await simpleParser(raw.content);
        const fromAddr = mail.from?.value[0]?.address ?? "";
        const fromName = mail.from?.value[0]?.name ?? "";
        const subject = mail.subject ?? "";
        const body = (mail.text ?? "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000);
        const sentAt = mail.date ?? new Date();
        const job = matchJob({ fromAddress: fromAddr, fromName, subject }, jobs, body);
        if (!job) continue; // From a hiring system, but not about a job you're tracking: skip it entirely.

        const ics = mail.attachments.find((a) => /calendar|ics/i.test(a.contentType) || /\.ics$/i.test(a.filename ?? ""));
        let meeting = ics ? parseIcs(ics.content.toString("utf8")) : null;
        let kind: MailKind = isCanceled(subject) ? "canceled" : meeting ? "interview" : classifyRules(subject, body);
        let summary = "";
        let method = "rules";
        if (useLlm) {
          try {
            const t = await triage(subject, `${fromName} <${fromAddr}>`, body, sentAt, job.id);
            if (t) {
              kind = isCanceled(subject) ? "canceled" : meeting ? "interview" : t.kind;
              summary = t.summary;
              meeting = meeting ?? t.meeting;
              method = "llm";
            }
          } catch (e) {
            const msg = e instanceof BudgetBlocked ? e.message : describeLlmError(e);
            if (!result.notes.includes(msg)) result.notes.push(msg);
          }
        }
        if (meeting && !meeting.location) meeting.location = meetingLink(body);

        let statusChange: string | null = null;
        const target = targetStatus(kind, job.status, `${subject}\n${body}`);
        if (target) {
          const before = job.status;
          const note = `Email: ${subject}`.slice(0, 200);
          const app = target.forwardOnly ? await advanceTo(job.id, target.status, note) : await setStatus(job.id, target.status, note);
          if (app.status !== before) {
            statusChange = app.status;
            job.status = app.status;
          }
        }

        let calendarStatus = "none";
        const eventTitle = `${job.companyName} interview: ${job.title}`;
        if (kind === "canceled" && meeting) {
          await removeFromCalendar(eventTitle, meeting.start).catch(() => undefined);
          await prisma.jobEmail.updateMany({ where: { jobId: job.id, meetingStart: meeting.start, calendarStatus: "added" }, data: { calendarStatus: "canceled" } });
        }
        if (kind === "interview" && meeting && meeting.start > new Date()) {
          try {
            await addToCalendar({
              title: eventTitle,
              start: meeting.start,
              end: meeting.end,
              location: meeting.location,
              notes: `From ${fromName || fromAddr}: ${subject}\n\nOpen in Sprung Back: http://127.0.0.1:3000/jobs/${job.id}`,
            }, await getInterviewCalendar());
            calendarStatus = "added";
            result.calendarAdded++;
          } catch (e) {
            calendarStatus = "failed";
            result.notes.push(`Couldn't add to Calendar: ${(e as Error).message}`);
          }
        }

        await prisma.jobEmail.create({
          data: {
            messageId: c.messageId, jobId: job.id, fromName, fromAddress: fromAddr, subject, sentAt, body, kind, summary, method,
            meetingStart: meeting?.start ?? null, meetingEnd: meeting?.end ?? null, meetingLocation: meeting?.location ?? null, calendarStatus, statusChange,
          },
        });
        result.added++;
        if (kind === "interview") result.interviews++;
        if (kind === "rejection") result.rejections++;
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
  await prisma.setting.upsert({ where: { key: LAST_SCAN }, create: { key: LAST_SCAN, value: started.toISOString() }, update: { value: started.toISOString() } });
  return result;
}

export async function lastScanAt(): Promise<Date | null> {
  const row = await prisma.setting.findUnique({ where: { key: LAST_SCAN } });
  return row ? new Date(row.value) : null;
}
