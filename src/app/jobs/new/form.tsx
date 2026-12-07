"use client";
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
      <div className="card p-4 space-y-2">
        <label className="label" htmlFor="url">Job URL</label>
        <div className="flex gap-2">
          <input id="url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://job-boards.greenhouse.io/company/jobs/123…" />
          <button className="btn" disabled={!url || !!busy} onClick={async () => {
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
          }}>{busy === "extract" ? "Extracting…" : "Extract"}</button>
        </div>
      </div>
      <ErrorNote text={err} />
      {info && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</div>}
      <div className="card p-4 grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="companyName">Company *</label><input id="companyName" className="input" value={d.companyName} onChange={set("companyName")} /></div>
        <div><label className="label" htmlFor="title">Title *</label><input id="title" className="input" value={d.title} onChange={set("title")} /></div>
        <div><label className="label" htmlFor="location">Location</label><input id="location" className="input" value={d.location} onChange={set("location")} placeholder="New York, NY" /></div>
        <div>
          <label className="label" htmlFor="remoteType">Work arrangement</label>
          <select id="remoteType" className="input" value={d.remoteType} onChange={set("remoteType")}><option value="unknown">Unknown</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select>
        </div>
        <div><label className="label" htmlFor="salaryMin">Salary min (annual)</label><input id="salaryMin" type="number" className="input" value={d.salaryMin} onChange={set("salaryMin")} /></div>
        <div><label className="label" htmlFor="salaryMax">Salary max (annual)</label><input id="salaryMax" type="number" className="input" value={d.salaryMax} onChange={set("salaryMax")} /></div>
        <div className="col-span-2"><label className="label" htmlFor="sourceUrl">Application / source URL</label><input id="sourceUrl" className="input" value={d.sourceUrl} onChange={set("sourceUrl")} /></div>
        <div className="col-span-2"><label className="label" htmlFor="description">Full job description *</label><textarea id="description" className="input h-80 font-mono text-xs" value={d.description} onChange={set("description")} placeholder="Paste the entire posting, including responsibilities and requirements." /></div>
        <div className="col-span-2 flex justify-end gap-2">
          <button className="btn" onClick={() => { setD(EMPTY); setUrl(""); setErr(null); setInfo(null); }}>Clear</button>
          <button className="btn-primary" disabled={!!busy} onClick={async () => {
            setBusy("save"); setErr(null);
            try {
              const r = await api<{ id: string }>("/api/jobs", "POST", { ...d, salaryMin: d.salaryMin ? Number(d.salaryMin) : null, salaryMax: d.salaryMax ? Number(d.salaryMax) : null });
              // Full navigation: client-side push can stall in dev while the job route compiles.
              window.location.assign(`/jobs/${r.id}`);
            } catch (e) { setErr((e as Error).message); setBusy(false); }
          }}>{busy === "save" ? "Saving…" : "Save job"}</button>
        </div>
      </div>
    </div>
  );
}
