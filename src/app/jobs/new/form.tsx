"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { FormField } from "@/components/form-field";
import { focusFirstProblem, linkProblem, needed, payRangeProblem } from "@/lib/forms";

type Draft = { companyName: string; title: string; description: string; location: string; remoteType: string; sourceUrl: string; salaryMin: string; salaryMax: string; atsProvider?: string; providerJobId?: string };
const EMPTY: Draft = { companyName: "", title: "", description: "", location: "", remoteType: "unknown", sourceUrl: "", salaryMin: "", salaryMax: "" };

export function ManualJobForm() {
  const [url, setUrl] = useState("");
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<false | "extract" | "save">(false);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [urlError, setUrlError] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const problems: Partial<Record<keyof Draft, string>> = {
    companyName: needed(d.companyName, "Enter the company's name."),
    title: needed(d.title, "Enter the job title."),
    description: needed(d.description, "Paste the job description.") ?? (d.description.trim().length < 80 ? "This is too short to score. Paste the full posting, at least a few sentences." : undefined),
    sourceUrl: linkProblem(d.sourceUrl),
    salaryMax: payRangeProblem(d.salaryMin, d.salaryMax),
  };
  const problem = (k: keyof Draft) => (tried || touched.includes(k) ? problems[k] : undefined);
  const leave = (k: keyof Draft) => () => setTouched((t) => (t.includes(k) ? t : [...t, k]));
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <Card className="block gap-0 py-0 p-4">
        <FormField id="url" label="Link to the job" required={false} hint="Paste a link and we'll fill in what we can. For example, https://job-boards.greenhouse.io/company/jobs/123. Or type the details below." error={urlError}>
          {(c) => <div className="flex gap-2">
          <Input {...c} type="url" value={url} onChange={(e) => { setUrl(e.target.value); setUrlError(undefined); }} />
          <Button variant="outline" disabled={!!busy} onClick={async () => {
 const bad = needed(url, "Paste a link first.") ?? linkProblem(url);
 setUrlError(bad);
 if (bad) return;
 setBusy("extract"); setErr(null); setInfo(null);
 try {
 const r = await api<{ ok: boolean; message: string; job?: Record<string, unknown> }>("/api/jobs/extract", "POST", { url, company: d.companyName || undefined });
 const j = r.job ?? {};
 setD({
 ...d, sourceUrl: url,
 companyName: String(j.companyName ?? d.companyName ?? ""), title: String(j.title ?? d.title ?? ""), description: String(j.description ?? d.description ?? ""),
 location: String(j.location ?? ""), remoteType: String(j.remoteType ?? "unknown"),
 salaryMin: j.salaryMin ? String(j.salaryMin) : "", salaryMax: j.salaryMax ? String(j.salaryMax) : "",
 atsProvider: j.atsProvider as string | undefined, providerJobId: j.providerJobId as string | undefined,
 });
 (r.ok ? setInfo : setErr)(r.message);
 } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
 }}>{busy === "extract" ? "Filling in…" : "Fill in details"}</Button>
          </div>}
        </FormField>
      </Card>
      <ErrorNote text={err} />
      {info && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</div>}
      <Card className="block gap-0 py-0 p-5">
        <form ref={form} noValidate className="space-y-5" onSubmit={async (e) => {
 e.preventDefault();
 if (busy) return;
 setTried(true);
 if (Object.values(problems).some(Boolean)) { requestAnimationFrame(() => focusFirstProblem(form.current ?? document)); return; }
 setBusy("save"); setErr(null);
 try {
 const r = await api<{ id: string }>("/api/jobs", "POST", { ...d, salaryMin: d.salaryMin ? Number(d.salaryMin) : null, salaryMax: d.salaryMax ? Number(d.salaryMax) : null });
 // Full navigation: client-side push can stall in dev while the job route compiles.
 window.location.assign(`/jobs/${r.id}`);
 } catch (e) { setErr((e as Error).message); setBusy(false); }
        }}>
          <FormField id="companyName" label="Company" required error={problem("companyName")} className="max-w-md">{(c) => <Input {...c} value={d.companyName} onChange={set("companyName")} onBlur={leave("companyName")} />}</FormField>
          <FormField id="title" label="Job title" required error={problem("title")} className="max-w-md">{(c) => <Input {...c} value={d.title} onChange={set("title")} onBlur={leave("title")} />}</FormField>
          <FormField id="description" label="Full job description" required hint="Paste the whole posting, including responsibilities and requirements. This is what we score." error={problem("description")}>{(c) => <Textarea {...c} className="h-80 text-sm" value={d.description} onChange={set("description")} onBlur={leave("description")} />}</FormField>
          <FormField id="location" label="Location" required={false} hint="City and state. For example, New York, NY." className="max-w-xs">{(c) => <Input {...c} value={d.location} onChange={set("location")} />}</FormField>
          <FormField id="remoteType" label="Work arrangement" required={false} className="max-w-[14rem]">{(c) => <NativeSelect {...c} value={d.remoteType} onChange={set("remoteType")}><option value="unknown">Not sure</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></NativeSelect>}</FormField>
          <div className="flex flex-wrap items-start gap-4">
            <FormField id="salaryMin" label="Lowest pay" required={false} hint="Dollars per year" className="w-44">{(c) => <Input {...c} type="number" min={0} inputMode="numeric" value={d.salaryMin} onChange={set("salaryMin")} />}</FormField>
            <FormField id="salaryMax" label="Highest pay" required={false} hint="Dollars per year" error={problem("salaryMax")} className="w-44">{(c) => <Input {...c} type="number" min={0} inputMode="numeric" value={d.salaryMax} onChange={set("salaryMax")} onBlur={leave("salaryMax")} />}</FormField>
          </div>
          <FormField id="sourceUrl" label="Link to apply" required={false} hint="Starts with https://" error={problem("sourceUrl")}>{(c) => <Input {...c} type="url" value={d.sourceUrl} onChange={set("sourceUrl")} onBlur={leave("sourceUrl")} />}</FormField>
          <div className="flex justify-end border-t pt-4"><Button type="submit" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save job"}</Button></div>
        </form>
      </Card>
    </div>
  );
}
