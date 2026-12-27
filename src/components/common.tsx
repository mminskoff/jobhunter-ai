import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { LogoImg } from "./logo-img";
import { Flag as FlagIcon } from "lucide-react";
import { daysSince } from "@/lib/apps/followups";

/** The match in words, with the score. The dot is filled for a strong match, so it doesn't rely on color. */
export function ScoreBadge({ score, size = "sm" }: { score: number | null | undefined; size?: "sm" | "lg" }) {
  const type = size === "lg" ? "text-base" : "text-sm";
  if (score == null) return <span className={`text-muted-foreground ${type}`}>Not scored</span>;
  const [word, dot] = score >= 75 ? ["Strong", "bg-primary"] : score >= 60 ? ["Good", "border-2 border-primary"] : ["Low", "border-2 border-muted-foreground"];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground ${type}`} title="Match score (helps you choose, not a prediction)">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot}`} />
      <span>{word}<span className="hidden sm:inline"> match</span></span>
      <span className="font-semibold text-foreground tabular-nums">{score}</span>
    </span>
  );
}

/** Page title row: optional back link, title, one-line description, and actions on the right. */
export function PageHeader({ title, description, actions, back, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="mb-6 space-y-1">
      {back && <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">← {back.label}</Link>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1>{title}</h1>
          {description && <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>}
          {children}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 md:shrink-0">{actions}</div>}
      </div>
    </header>
  );
}

/** A company's initials, with its logo on top when there is one. */
export function CompanyAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  const letters = name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const dim = size === "lg" ? "size-11 text-base rounded-xl" : "size-8 text-xs rounded-lg";
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center overflow-hidden font-semibold ring-1 ring-inset ring-border bg-muted text-muted-foreground ${dim}`}>
      {letters}
      {name && name !== "?" && <LogoImg name={name} />}
    </span>
  );
}

const STATUS_STYLE: Record<string, string> = {
  verified: "bg-success-soft text-success",
  verified_no_matches: "bg-success-soft text-success",
  unverified: "bg-muted text-muted-foreground",
  invalid_board: "bg-danger-soft text-danger",
  feed_error: "bg-warning-soft text-warning",
  rate_limited: "bg-warning-soft text-warning",
  unsupported: "bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<string, string> = {
  verified: "Verified",
  verified_no_matches: "Verified · no matching roles now",
  unverified: "Not checked yet",
  invalid_board: "Invalid board ID",
  feed_error: "Feed failed (temporary?)",
  rate_limited: "Rate limited",
  unsupported: "Unsupported ATS",
};
const QUIET = "bg-muted text-muted-foreground ring-border";
const APP_STATUS_TONE: Record<string, string> = {
  Discovered: QUIET,
  Interested: "bg-info-soft text-info ring-info/20",
  "Resume Drafted": "bg-info-soft text-info ring-info/20",
  "Ready to Apply": "bg-warning-soft text-warning ring-warning/20",
  Applied: "bg-success text-primary-foreground ring-success",
  "Recruiter Screen": "bg-primary-soft text-primary-strong ring-primary/20",
  Interviewing: "bg-primary-soft text-primary-strong ring-primary/20",
  Offer: "bg-success text-primary-foreground ring-success",
  Rejected: "bg-danger-soft text-danger ring-danger/20",
  Withdrawn: QUIET,
};

/** Application stage as a pill: solid green for Applied and Offer, indigo while you're talking to them. */
export function AppStatusBadge({ status }: { status: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${APP_STATUS_TONE[status] ?? QUIET}`}>{status}</span>;
}

/** Follow-up flag: set by hand, or shown automatically once an application has been quiet long enough. */
export function FollowUpChip({ kind, quietDays, compact = false }: { kind: "due" | "manual"; quietDays: number | null; compact?: boolean }) {
  const text = kind === "manual" ? "Flagged to follow up" : `Follow up · quiet ${quietDays} days`;
  return (
    <span title={text} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning ring-1 ring-inset ring-warning/20">
      <FlagIcon className="size-3 fill-current" />{compact ? (kind === "manual" ? "Flagged" : `${quietDays}d quiet`) : text}
    </span>
  );
}

export { daysSince };
/** e.g. "Applied Dec 2 · 14 days ago". */
export function appliedLabel(d: Date): string {
  const n = daysSince(d);
  return `Applied ${fmtDate(d)} · ${n === 0 ? "today" : n === 1 ? "1 day ago" : `${n} days ago`}`;
}

export function FeedStatus({ status }: { status: string }) {
  return <Badge variant="outline" className={`border-transparent ${STATUS_STYLE[status] ?? "bg-muted"}`}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function FactBadge({ status }: { status: string }) {
  const m: Record<string, [string, string]> = {
    verified: ["Verified (resume)", "bg-success-soft text-success"],
    user_confirmed: ["Confirmed by you", "bg-info-soft text-info"],
    unverified: ["Unverified", "bg-warning-soft text-warning"],
    ai_suggestion: ["AI suggestion", "bg-accent text-accent-foreground"],
  };
  const [l, c] = m[status] ?? [status, "bg-muted"];
  return <Badge variant="outline" className={`border-transparent ${c}`}>{l}</Badge>;
}

export function money(min: number | null, max: number | null, period?: string | null, currency?: string | null) {
  if (!min && !max) return "Unknown";
  const f = (n: number) => (period === "hour" ? `$${n}` : `$${Math.round(n / 1000)}K`);
  const cur = currency && currency !== "USD" ? ` ${currency}` : "";
  const per = period === "hour" ? "/hr" : "";
  return min && max && min !== max ? `${f(min)}–${f(max)}${per}${cur}` : `${f((max ?? min)!)}${per}${cur}`;
}

export function Empty({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-2 border-dashed py-12 text-center text-sm text-muted-foreground shadow-none">
      {icon && <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">{icon}</div>}
      <div className="max-w-md">{children}</div>
    </Card>
  );
}

export function Stat({ label, value, href, tone, icon, hint }: { label: string; value: number | string; href?: string; tone?: "warn" | "good"; icon?: React.ReactNode; hint?: string }) {
  const color = tone === "warn" && value ? "text-warning" : tone === "good" && value ? "text-success" : "text-foreground";
  const body = (
    <Card className={`h-full gap-0 py-0 p-4 transition-all ${href ? "hover:bg-muted" : ""}`}>
      <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
        <span>{label}</span>
        {icon && <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-3.5">{icon}</span>}
      </div>
      <div className={`mt-2 text-[28px] leading-none font-semibold tracking-tight tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/** Render **bold** markup safely. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <span key={i}>{p}</span>))}
    </>
  );
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
