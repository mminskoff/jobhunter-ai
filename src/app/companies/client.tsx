"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { FormField } from "@/components/form-field";

type Preview = { rows: { line: number; ok: boolean; errors: string[]; action: string; data?: { name: string; atsProvider: string; atsBoardId?: string } }[]; counts: Record<string, number>; missingColumns: string[] };

export function CompanyImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string>();
  const [done, setDone] = useState<string | null>(null);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Import companies from CSV…</Button>;
  return (
    <Card className="block gap-0 py-0 p-4 space-y-3">
      <div className="flex justify-between"><h2>Import CSV</h2><button className="text-sm text-muted-foreground" onClick={() => setOpen(false)}>Close</button></div>
      <p className="text-xs text-muted-foreground">Columns: name (required), website, careersUrl, tier (1–3), atsProvider (greenhouse | lever | ashby | unknown | unsupported), atsBoardId, notes. Existing names are updated, duplicates in the file skipped. Imported feeds start as “not checked yet.”</p>
      <FormField label="Choose a CSV file">{(c) => <input {...c} type="file" accept=".csv,text/csv" className="block text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setPreview(null); setCsvError(undefined); } }} />}</FormField>
      <FormField label="Or paste the rows here" hint="Include the row of column names at the top." error={csvError}>{(c) => <Textarea {...c} className="h-32 font-mono text-xs" value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); setCsvError(undefined); }} />}</FormField>
      <ErrorNote text={err} />
      <div className="flex gap-2">
        <Button variant="secondary" onClick={async () => { if (!csv.trim()) { setCsvError("Choose a file or paste some rows first."); return; } setErr(null); setDone(null); try { setPreview(await api<Preview>("/api/companies/import", "POST", { csv })); } catch (e) { setErr((e as Error).message); } }}>Preview</Button>
        <Button disabled={!preview || preview.missingColumns.length> 0} onClick={async () => { setErr(null); try { const r = await api<{ created: number; updated: number }>("/api/companies/import", "POST", { csv, commit: true }); setDone(`Imported: ${r.created} created, ${r.updated} updated.`); setPreview(null); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Import valid rows</Button>
      </div>
      {done && <p className="text-sm text-success">{done}</p>}
      {preview && (
        <div className="text-sm">
          {preview.missingColumns.length > 0 && <ErrorNote text={`Missing column(s): ${preview.missingColumns.join(", ")}`} />}
          <p className="mb-2">{preview.counts.create} new · {preview.counts.update} update · {preview.counts.duplicate} duplicate · {preview.counts.invalid} invalid</p>
          <div className="max-h-64 overflow-auto border rounded">
            <Table className="w-full text-xs">
              <TableBody>
                {preview.rows.map((r) => (
                  <TableRow key={r.line} className={r.ok ? "" : "bg-danger-soft"}>
                    <TableCell className="align-top whitespace-normal">{r.line}</TableCell><TableCell className="align-top whitespace-normal">{r.data?.name}</TableCell><TableCell className="align-top whitespace-normal">{r.data?.atsProvider}{r.data?.atsBoardId ? ` / ${r.data.atsBoardId}` : ""}</TableCell><TableCell className="align-top whitespace-normal">{r.action}</TableCell><TableCell className="align-top whitespace-normal text-danger">{r.errors.join("; ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </Card>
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
    <span className="inline-flex flex-wrap items-center gap-2">
      <div className="w-32"><NativeSelect aria-label="Tiers to refresh" value={tier} onChange={(e) => setTier(e.target.value)}>
        <option value="1">Tier 1</option><option value="2">Tiers 1–2</option><option value="3">All tiers</option>
      </NativeSelect></div>
      <Button disabled={s.running} onClick={async () => {
 const st = await api<State>("/api/companies/refresh-all", "POST", { tierMax: Number(tier) });
 setS(st);
 const poll = async () => { const x = await api<State>("/api/companies/refresh-all", "GET"); setS(x); router.refresh(); if (x.running) setTimeout(poll, 2500); };
 setTimeout(poll, 1500);
 }}>{s.running ? `Refreshing ${s.done}/${s.total}…` : "Refresh feeds"}</Button>
      {s.running && <span className="text-xs text-muted-foreground">{s.current}</span>}
      {!s.running && s.total ? <span className="text-xs text-muted-foreground">Last run: {s.done}/{s.total} feeds, {s.newJobs} new jobs, {s.errors} errors</span> : null}
    </span>
  );
}
