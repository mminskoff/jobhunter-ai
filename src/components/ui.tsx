import Link from "next/link";

export function ScoreBadge({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="pill bg-zinc-100 text-zinc-500">—</span>;
  const c = score >= 75 ? "bg-emerald-100 text-emerald-800" : score >= 60 ? "bg-amber-100 text-amber-800" : "bg-zinc-100 text-zinc-600";
  return <span className={`pill ${c} tabular-nums`} title="Match score (prioritization aid, not a prediction)">{score}</span>;
}

const STATUS_STYLE: Record<string, string> = {
  verified: "bg-emerald-100 text-emerald-800",
  verified_no_matches: "bg-emerald-50 text-emerald-700",
  unverified: "bg-zinc-100 text-zinc-600",
  invalid_board: "bg-red-100 text-red-800",
  feed_error: "bg-orange-100 text-orange-800",
  rate_limited: "bg-amber-100 text-amber-800",
  unsupported: "bg-zinc-100 text-zinc-500",
};
const STATUS_LABEL: Record<string, string> = {
  verified: "Verified",
  verified_no_matches: "Verified · no design roles now",
  unverified: "Not checked yet",
  invalid_board: "Invalid board ID",
  feed_error: "Feed failed (temporary?)",
  rate_limited: "Rate limited",
  unsupported: "Unsupported ATS",
};
export function FeedStatus({ status }: { status: string }) {
  return <span className={`pill ${STATUS_STYLE[status] ?? "bg-zinc-100"}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function FactBadge({ status }: { status: string }) {
  const m: Record<string, [string, string]> = {
    verified: ["Verified (resume)", "bg-emerald-50 text-emerald-700 border border-emerald-200"],
    user_confirmed: ["Confirmed by you", "bg-sky-50 text-sky-700 border border-sky-200"],
    unverified: ["Unverified", "bg-amber-50 text-amber-800 border border-amber-200"],
    ai_suggestion: ["AI suggestion", "bg-violet-50 text-violet-700 border border-violet-200"],
  };
  const [l, c] = m[status] ?? [status, "bg-zinc-100"];
  return <span className={`pill ${c}`}>{l}</span>;
}

export function money(min: number | null, max: number | null, period?: string | null, currency?: string | null) {
  if (!min && !max) return "Unknown";
  const f = (n: number) => (period === "hour" ? `$${n}` : `$${Math.round(n / 1000)}K`);
  const cur = currency && currency !== "USD" ? ` ${currency}` : "";
  const per = period === "hour" ? "/hr" : "";
  return min && max && min !== max ? `${f(min)}–${f(max)}${per}${cur}` : `${f((max ?? min)!)}${per}${cur}`;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-sm text-zinc-500">{children}</div>;
}

export function Stat({ label, value, href, tone }: { label: string; value: number | string; href?: string; tone?: "warn" }) {
  const body = (
    <div className={`card p-4 ${href ? "hover:border-zinc-400" : ""}`}>
      <div className={`text-2xl font-semibold tabular-nums ${tone === "warn" && value ? "text-orange-700" : ""}`}>{value}</div>
      <div className="text-xs text-zinc-500 mt-1">{label}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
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
