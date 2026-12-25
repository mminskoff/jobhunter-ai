import type { JobEmail } from "@prisma/client";
import { CalendarCheck, Mail } from "lucide-react";
import { ActionButton } from "./client";

const KIND: Record<string, [string, string]> = {
  interview: ["Interview", "bg-violet-50 text-violet-700 ring-violet-600/20"],
  canceled: ["Canceled", "bg-stone-100 text-stone-600 ring-stone-500/20"],
  rejection: ["Rejection", "bg-rose-50 text-rose-700 ring-rose-600/20"],
  next_steps: ["Next steps", "bg-amber-50 text-amber-800 ring-amber-600/25"],
  applied: ["Application received", "bg-emerald-50 text-emerald-700 ring-emerald-600/20"],
  other: ["Update", "bg-stone-50 text-stone-600 ring-stone-500/15"],
};

const when = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Every job email found for this application, newest first. */
export function EmailThread({ emails }: { emails: JobEmail[] }) {
  if (!emails.length) return null;
  return (
    <section id="emails" data-testid="email-thread" className="rounded-2xl border bg-card p-5 text-sm scroll-mt-4">
      <div className="mb-3 flex items-center gap-2">
        <Mail className="size-4 text-muted-foreground" />
        <h2>Emails</h2>
        <span className="text-xs text-muted-foreground">{emails.length}</span>
      </div>
      <ol className="space-y-2">
        {emails.map((e) => <EmailItem key={e.id} e={e} />)}
      </ol>
    </section>
  );
}

/** One email: label, subject, sender, AI summary and meeting; click to read the full text. */
export function EmailItem({ e, job }: { e: JobEmail; job?: { id: string; title: string; companyName: string } | null }) {
  const [label, tone] = KIND[e.kind] ?? KIND.other;
  return (
    <li className="rounded-xl border bg-background/60" data-testid="email-item">
      <details>
        <summary className="flex cursor-pointer list-none items-start gap-3 px-3.5 py-3">
          <span className={`mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tone}`}>{label}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{e.subject || "(no subject)"}</span>
            <span className="block text-xs text-muted-foreground">
              {e.fromName || e.fromAddress} · {when(e.sentAt)}
              {job && <> · <a href={`/jobs/${job.id}#emails`} className="text-primary hover:underline">{job.companyName}: {job.title}</a></>}
            </span>
            {e.summary && <span className="mt-1 block text-[13px] text-foreground/80">{e.summary}</span>}
            {e.meetingStart && (
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-accent-foreground">
                <CalendarCheck className="size-3.5" />
                {when(e.meetingStart)}
                {e.calendarStatus === "added" ? " · on your calendar" : e.calendarStatus === "failed" ? " · couldn't add to Calendar" : e.calendarStatus === "canceled" ? " · removed from calendar" : ""}
              </span>
            )}
            {e.statusChange && <span className="mt-1 block text-xs text-muted-foreground">Status set to {e.statusChange}</span>}
          </span>
        </summary>
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap border-t px-3.5 py-3 font-sans text-[13px] leading-relaxed text-foreground/80">{e.body}</pre>
      </details>
        {e.meetingStart && e.kind !== "canceled" && (
          <div className="flex items-center gap-2 border-t px-3.5 py-2.5">
            <ActionButton url={`/api/mail/${e.id}/calendar`} label={e.calendarStatus === "added" ? "Add to Calendar again" : "Add to Calendar"} busyLabel="Adding…" testId={`add-calendar-${e.id}`} />
            <span className="text-xs text-muted-foreground">{e.meetingStart < new Date() ? "This meeting already happened." : "Opens in your Mac's Calendar app."}</span>
          </div>
        )}
    </li>
  );
}

export { KIND as EMAIL_KINDS };
