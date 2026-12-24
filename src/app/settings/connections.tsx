"use client";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";

export function ConnectionsPanel({ count, importedAt }: { count: number; importedAt: string | null }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const upload = async (f: File) => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await api<{ imported: number; skipped: number; companies: number }>("/api/connections", "POST", { csv: await f.text() });
      setMsg(`Imported ${r.imported} connections at ${r.companies} companies.${r.skipped ? ` Skipped ${r.skipped} with no company listed.` : ""}`);
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  const clear = async () => {
    if (!confirm("Remove the connections from your LinkedIn file? People you added yourself stay, and your LinkedIn account isn't affected.")) return;
    setErr(null);
    try { await api("/api/connections", "DELETE"); setMsg("Connections removed."); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section id="connections" className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-3 scroll-mt-4" aria-label="LinkedIn connections">
      <h2>LinkedIn connections (for referrals)</h2>
      <p className="text-muted-foreground">
        Shows who you know at each company, so you can ask for a referral. This uses LinkedIn&apos;s own export of your connections. The app never
        logs into LinkedIn and never sends messages.
      </p>
      <p className="rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-warning">
        <b>New files may not work.</b> LinkedIn is reported to have removed companies and job titles from this file on December 20, 2026. A file
        you downloaded before then still works. Otherwise, open a job and add people under <b>Who you know here</b>.
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>On LinkedIn, go to <b>Settings → Data privacy → Get a copy of your data</b>.</li>
        <li>Choose <b>Connections</b> only, then <b>Request archive</b>. LinkedIn emails you a download link, usually within about 10 minutes.</li>
        <li>Unzip it and choose <b>Connections.csv</b> below.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" id="connections-file" aria-label="Connections.csv file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button disabled={busy} onClick={() => file.current?.click()}>{busy ? "Importing…" : count ? "Replace with a newer file" : "Choose Connections.csv"}</Button>
        {count > 0 && <Button variant="tertiary" onClick={clear}>Remove</Button>}
        <span className="text-muted-foreground" data-testid="connections-count">
          {count ? `${count} connections saved${importedAt ? ` · imported ${new Date(importedAt).toLocaleDateString()}` : ""}` : "No connections imported yet."}
        </span>
      </div>
      {msg && <p className="text-success">{msg}</p>}
      <ErrorNote text={err} />
      <p className="text-xs text-muted-foreground">Companies come from each person&apos;s profile when you exported, so people may have moved on. Check their profile before you reach out.</p>
    </section>
  );
}
