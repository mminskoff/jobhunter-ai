"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/client";
import { APPLICATION_STATUSES } from "@/lib/types";

export function AppRow({ jobId, status, appliedAt, notes }: { jobId: string; status: string; appliedAt: string; notes: string }) {
  const router = useRouter();
  const [n, setN] = useState(notes);
  const [err, setErr] = useState<string | null>(null);
  const post = async (b: object) => { setErr(null); try { await api(`/api/applications/${jobId}`, "POST", b); router.refresh(); } catch (e) { setErr((e as Error).message); } };
  return (
    <>
      <td className="td">
        <select aria-label="Status" className="input !w-40" value={status} onChange={(e) => post({ status: e.target.value })}>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        {err && <div className="text-xs text-red-700">{err}</div>}
      </td>
      <td className="td"><input aria-label="Applied date" type="date" className="input !w-36" defaultValue={appliedAt} onBlur={(e) => e.target.value !== appliedAt && post({ appliedAt: e.target.value || null })} /></td>
      <td className="td"><input aria-label="Notes" className="input min-w-56" value={n} onChange={(e) => setN(e.target.value)} onBlur={() => n !== notes && post({ notes: n })} /></td>
    </>
  );
}
