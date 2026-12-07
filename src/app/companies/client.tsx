"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ErrorNote } from "@/components/client";

type Preview = { rows: { line: number; ok: boolean; errors: string[]; action: string; data?: { name: string; atsProvider: string; atsBoardId?: string } }[]; counts: Record<string, number>; missingColumns: string[] };

export function CompanyImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Import companies from CSV…</button>;
  return (
    <div className="card p-4 space-y-3">
      <div className="flex justify-between"><h2>Import CSV</h2><button className="text-sm text-zinc-500" onClick={() => setOpen(false)}>Close</button></div>
      <p className="text-xs text-zinc-500">Columns: name (required), website, careersUrl, tier (1–3), atsProvider (greenhouse | lever | ashby | unknown | unsupported), atsBoardId, notes. Existing names are updated, duplicates in the file skipped. Imported feeds start as “not checked yet.”</p>
      <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
      <textarea className="input font-mono text-xs h-32" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="…or paste CSV here" />
      <ErrorNote text={err} />
      <div className="flex gap-2">
        <button className="btn" disabled={!csv.trim()} onClick={async () => { setErr(null); setDone(null); try { setPreview(await api<Preview>("/api/companies/import", "POST", { csv })); } catch (e) { setErr((e as Error).message); } }}>Preview</button>
        <button className="btn-primary" disabled={!preview || preview.missingColumns.length > 0} onClick={async () => { setErr(null); try { const r = await api<{ created: number; updated: number }>("/api/companies/import", "POST", { csv, commit: true }); setDone(`Imported: ${r.created} created, ${r.updated} updated.`); setPreview(null); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Import valid rows</button>
      </div>
      {done && <p className="text-sm text-emerald-700">{done}</p>}
      {preview && (
        <div className="text-sm">
          {preview.missingColumns.length > 0 && <ErrorNote text={`Missing column(s): ${preview.missingColumns.join(", ")}`} />}
          <p className="mb-2">{preview.counts.create} new · {preview.counts.update} update · {preview.counts.duplicate} duplicate · {preview.counts.invalid} invalid</p>
          <div className="max-h-64 overflow-auto border rounded">
            <table className="w-full text-xs">
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.line} className={r.ok ? "" : "bg-red-50"}>
                    <td className="td">{r.line}</td><td className="td">{r.data?.name}</td><td className="td">{r.data?.atsProvider}{r.data?.atsBoardId ? ` / ${r.data.atsBoardId}` : ""}</td><td className="td">{r.action}</td><td className="td text-red-700">{r.errors.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

type State = { running: boolean; total?: number; done?: number; current?: string; errors?: number; newJobs?: number };
export function RefreshAll() {
  const router = useRouter();
  const [s, setS] = useState<State>({ running: false });
  const [tier, setTier] = useState("1");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const st = await api<State>("/api/companies/refresh-all", "GET").catch(() => ({ running: false }));
      setS(st);
      if (st.running) { t = setTimeout(poll, 2500); router.refresh(); }
    };
    poll();
    return () => clearTimeout(t);
  }, [router]);
  return (
    <span className="inline-flex items-center gap-2">
      <select aria-label="Tiers to refresh" className="input w-32" value={tier} onChange={(e) => setTier(e.target.value)}>
        <option value="1">Tier 1</option><option value="2">Tiers 1–2</option><option value="3">All tiers</option>
      </select>
      <button className="btn-primary" disabled={s.running} onClick={async () => {
        const st = await api<State>("/api/companies/refresh-all", "POST", { tierMax: Number(tier) });
        setS(st);
        const poll = async () => { const x = await api<State>("/api/companies/refresh-all", "GET"); setS(x); router.refresh(); if (x.running) setTimeout(poll, 2500); };
        setTimeout(poll, 1500);
      }}>{s.running ? `Refreshing ${s.done}/${s.total}…` : "Refresh feeds"}</button>
      {s.running && <span className="text-xs text-zinc-500">{s.current}</span>}
      {!s.running && s.total ? <span className="text-xs text-zinc-500">Last run: {s.done}/{s.total} feeds, {s.newJobs} new jobs, {s.errors} errors</span> : null}
    </span>
  );
}
