"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { api, ErrorNote } from "@/components/client";

type Feature = "tailor" | "judge" | "interviewPrep" | "coverLetter" | "emailTriage" | "casePicks" | "resumeRead" | "bounce" | "practice";
type Summary = { month: number; allTime: number; byFeature: { feature: Feature; usd: number; calls: number }[]; cap: number; paused: Record<Feature, boolean> };

const LABELS: Record<Feature, string> = {
  tailor: "Resume tailoring",
  judge: "Trust check on rewrites",
  interviewPrep: "Interview prep research",
  coverLetter: "Cover letter drafts",
  emailTriage: "Job email sorting",
  casePicks: "Case-study picks",
  resumeRead: "Reading resumes (new profiles)",
  bounce: "Bounce, the helper",
  practice: "Interview practice pointers",
};
const usd = (n: number) => (n > 0 && n < 0.01 ? "<$0.01" : `$${n.toFixed(2)}`);

/** Settings → API spend: this month's total, a per-feature breakdown, the cap, and pause switches. */
export function SpendPanel({ initial, llm }: { initial: Summary; llm: boolean }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [cap, setCap] = useState(String(initial.cap));
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const put = async (body: object) => {
    setErr(null); setSaved(false);
    try { setS(await api<Summary>("/api/budget", "PUT", body)); setSaved(true); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  const pct = s.cap > 0 ? Math.min(100, (s.month / s.cap) * 100) : 0;
  return (
    <section id="spend" className="scroll-mt-4 space-y-4 rounded-2xl border bg-card p-5 text-sm shadow-card" aria-label="API spend">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2>API spend</h2>
          <p className="text-muted-foreground">Estimated from each Claude API call this app makes. It&apos;s billed to your Anthropic Console account, separate from your Claude plan.</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-semibold tabular-nums" data-testid="spend-month">{usd(s.month)}</div>
          <div className="text-xs text-muted-foreground">this month{s.cap > 0 ? ` of ${usd(s.cap)} cap` : " · no cap"} · {usd(s.allTime)} all time</div>
        </div>
      </div>
      {s.cap > 0 && <Progress value={pct} className={pct >= 90 ? "[&>div]:bg-orange-500" : ""} aria-label="Share of monthly cap used" />}
      {!llm && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">No API key is set, so nothing is being spent.</p>}
      <div className="divide-y rounded-lg border">
        {(Object.keys(LABELS) as Feature[]).map((f) => {
          const row = s.byFeature.find((r) => r.feature === f);
          return (
            <div key={f} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div>
                <div className="font-medium">{LABELS[f]}</div>
                <div className="text-xs text-muted-foreground">{row ? `${row.calls} calls · ${usd(row.usd)} this month` : "No calls this month"}</div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={!s.paused[f]} onChange={(e) => put({ paused: { [f]: !e.target.checked } })} data-testid={`enable-${f}`} />
                {s.paused[f] ? <span className="font-medium text-orange-600">Paused</span> : "On"}
              </label>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="cap" className="mb-1 text-xs text-muted-foreground">Monthly cap in dollars</Label><p id="cap-hint" className="mb-1.5 text-xs text-muted-foreground">Enter 0 for no cap.</p>
          <Input id="cap" aria-describedby="cap-hint" type="number" min={0} step={5} value={cap} onChange={(e) => setCap(e.target.value)} className="w-36" />
        </div>
        <Button variant="outline" onClick={() => put({ monthlyCapUsd: Number(cap) })}>Save cap</Button>
        {saved && <span className="text-xs text-emerald-700">Saved</span>}
      </div>
      <p className="text-xs text-muted-foreground">When the cap is reached, paid features stop and say why. Tailoring then falls back to the free deterministic mode.</p>
      <ErrorNote text={err} />
    </section>
  );
}
