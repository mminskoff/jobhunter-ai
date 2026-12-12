import { Rocket, Users } from "lucide-react";

export type FundingInfo = { status: string; stage: string | null; amount: string | null; year: number | null; quote: string };

export function fundingLabel(f: FundingInfo): string {
  if (f.status === "recent") return ["Raised", f.stage, f.year].filter(Boolean).join(" ");
  return f.stage ? `${f.stage} startup` : "Venture-backed";
}

const pill = "inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-medium ring-1 ring-inset";

/** Funding flag; hover shows the posting's own sentence. */
export function FundingBadge({ f }: { f: FundingInfo }) {
  const recent = f.status === "recent";
  return (
    <span title={`From their job posting: “${f.quote}”`} data-testid="funding-badge" className={`${pill} ${recent ? "bg-violet-50 text-violet-700 ring-violet-200" : "bg-stone-50 text-stone-600 ring-stone-200"}`}>
      <Rocket className="size-3" />{fundingLabel(f)}
    </span>
  );
}

export function ContactsBadge({ n, names }: { n: number; names?: string[] }) {
  return (
    <span title={names?.length ? `You know: ${names.join(", ")}` : undefined} data-testid="contacts-badge" className={`${pill} bg-sky-50 text-sky-700 ring-sky-200`}>
      <Users className="size-3" />Know {n}
    </span>
  );
}
