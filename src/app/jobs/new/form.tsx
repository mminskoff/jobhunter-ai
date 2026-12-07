"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";

type Draft = { companyName: string; title: string; description: string; location: string; remoteType: string; sourceUrl: string; salaryMin: string; salaryMax: string; atsProvider?: string; providerJobId?: string };
const EMPTY: Draft = { companyName: "", title: "", description: "", location: "", remoteType: "unknown", sourceUrl: "", salaryMin: "", salaryMax: "" };

export function ManualJobForm() {
  const [url, setUrl] = useState("");
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<false | "extract" | "save">(false);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <Card className="block gap-0 py-0 p-4 space-y-2">
        <Label htmlFor="url" className="mb-1 text-xs text-muted-foreground">Job URL</Label>
        <div className="flex gap-2">
          <Input id="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://job-boards.greenhouse.io/company/jobs/123…" />
          <Button variant="outline" disabled={!url || !!busy} onClick={async () => {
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
 }}>{busy === "extract" ? "Extracting…" : "Extract"}</Button>
        </div>
      </Card>
      <ErrorNote text={err} />
      {info && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</div>}
      <Card className="block gap-0 py-0 p-4 grid grid-cols-2 gap-3">
        <div><Label htmlFor="companyName" className="mb-1 text-xs text-muted-foreground">Company *</Label><Input id="companyName" value={d.companyName} onChange={set("companyName")} /></div>
        <div><Label htmlFor="title" className="mb-1 text-xs text-muted-foreground">Title *</Label><Input id="title" value={d.title} onChange={set("title")} /></div>
        <div><Label htmlFor="location" className="mb-1 text-xs text-muted-foreground">Location</Label><Input id="location" value={d.location} onChange={set("location")} placeholder="New York, NY" /></div>
        <div>
          <Label htmlFor="remoteType" className="mb-1 text-xs text-muted-foreground">Work arrangement</Label>
          <NativeSelect id="remoteType" value={d.remoteType} onChange={set("remoteType")}><option value="unknown">Unknown</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></NativeSelect>
        </div>
        <div><Label htmlFor="salaryMin" className="mb-1 text-xs text-muted-foreground">Salary min (annual)</Label><Input id="salaryMin" type="number" value={d.salaryMin} onChange={set("salaryMin")} /></div>
        <div><Label htmlFor="salaryMax" className="mb-1 text-xs text-muted-foreground">Salary max (annual)</Label><Input id="salaryMax" type="number" value={d.salaryMax} onChange={set("salaryMax")} /></div>
        <div className="col-span-2"><Label htmlFor="sourceUrl" className="mb-1 text-xs text-muted-foreground">Application / source URL</Label><Input id="sourceUrl" value={d.sourceUrl} onChange={set("sourceUrl")} /></div>
        <div className="col-span-2"><Label htmlFor="description" className="mb-1 text-xs text-muted-foreground">Full job description *</Label><Textarea id="description" className="h-80 font-mono text-xs" value={d.description} onChange={set("description")} placeholder="Paste the entire posting, including responsibilities and requirements." /></div>
        <div className="col-span-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => { setD(EMPTY); setUrl(""); setErr(null); setInfo(null); }}>Clear</Button>
          <Button disabled={!!busy} onClick={async () => {
 setBusy("save"); setErr(null);
 try {
 const r = await api<{ id: string }>("/api/jobs", "POST", { ...d, salaryMin: d.salaryMin ? Number(d.salaryMin) : null, salaryMax: d.salaryMax ? Number(d.salaryMax) : null });
 // Full navigation: client-side push can stall in dev while the job route compiles.
 window.location.assign(`/jobs/${r.id}`);
 } catch (e) { setErr((e as Error).message); setBusy(false); }
 }}>{busy === "save" ? "Saving…" : "Save job"}</Button>
        </div>
      </Card>
    </div>
  );
}
