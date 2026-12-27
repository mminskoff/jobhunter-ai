import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { LogoImg } from "./logo-img";
import { Flag as FlagIcon } from "lucide-react";
import { daysSince } from "@/lib/apps/followups";

export function ScoreBadge({ score, size = "sm" }: { score: number | null | undefined; size?: "sm" | "lg" }) {
  const big = size === "lg" ? "h-8 min-w-10 px-2 text-sm" : "h-6 min-w-9 px-1.5 text-xs";
  if (score == null) return <span className={`inline-flex items-center justify-center rounded-md bg-muted font-semibold text-muted-foreground ${big}`}>—</span>;
  const c = score >= 75 ? "bg-success-soft text-success ring-success/20" : score >= 60 ? "bg-warning-soft text-warning ring-warning/20" : "bg-muted text-muted-foreground ring-border";
  return <span className={`inline-flex items-center justify-center rounded-md font-semibold tabular-nums ring-1 ring-inset ${c} ${big}`} title="Match score (prioritization aid, not a prediction)">{score}</span>;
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

const AVATAR_TONES = ["bg-indigo-50 text-indigo-700", "bg-sky-50 text-sky-700", "bg-emerald-50 text-emerald-700", "bg-amber-50 text-amber-700", "bg-rose-50 text-rose-700", "bg-violet-50 text-violet-700", "bg-teal-50 text-teal-700", "bg-orange-50 text-orange-700"];

/** A stable colored monogram for a company (no logo fetching: the app stays local). */
export function CompanyAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const letters = name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const dim = size === "lg" ? "size-11 text-base rounded-xl" : "size-8 text-[11px] rounded-lg";
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center overflow-hidden font-semibold ring-1 ring-inset ring-black/5 ${dim} ${AVATAR_TONES[h % AVATAR_TONES.length]}`}>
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
const QUIET = "bg-muted text-muted-foreground";
const PLAIN = "bg-secondary text-foreground";
const APP_STATUS_TONE: Record<string, string> = {
  Discovered: QUIET,
  Interested: PLAIN,
  "Resume Drafted": PLAIN,
  "Ready to Apply": PLAIN,
  Applied: PLAIN,
  "Recruiter Screen": "bg-info-soft text-info",
  Interviewing: "bg-info-soft text-info",
  Offer: "bg-success-soft text-success",
  Rejected: QUIET,
  Withdrawn: QUIET,
};

/** Application stage as a small pill. Gray for most, blue once someone is talking to you, soft green for an offer. */
export function AppStatusBadge({ status }: { status: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${APP_STATUS_TONE[status] ?? QUIET}`}>{status}</span>;
}

/** The match in words, with the score. The dot is filled for a strong match, so it doesn't rely on color. */
export function MatchDot({ score }: { score: number | null }) {
  const strong = (score ?? 0) >= 75, good = (score ?? 0) >= 60;
  if (score == null) return <span className="text-sm text-muted-foreground">Not scored</span>;
  return (
    <span className="flex items-center gap-1.5 text-sm text-muted-foreground" title="Match score (helps you choose, not a prediction)">
      <span aria-hidden className={`size-2 rounded-full ${strong ? "bg-primary" : good ? "border-2 border-primary" : "border-2 border-muted-foreground"}`} />
      <span>{strong ? "Strong" : good ? "Good" : "Low"}<span className="hidden sm:inline"> match</span></span>
      <span className="w-6 text-right tabular-nums">{score}</span>
    </span>
  );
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
