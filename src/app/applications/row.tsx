"use client";
import { TableCell } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/client";
import { APPLICATION_STATUSES } from "@/lib/types";
import { celebrate, celebrationFor } from "@/lib/celebrate";

export function AppRow({ jobId, status, appliedAt, notes }: { jobId: string; status: string; appliedAt: string; notes: string }) {
  const router = useRouter();
  const [n, setN] = useState(notes);
  // Same as the job page: pick up a note Bounce added while this list is open.
  const [savedNotes, setSavedNotes] = useState(notes);
  if (notes !== savedNotes) { setSavedNotes(notes); if (n === savedNotes) setN(notes); }
  const [err, setErr] = useState<string | null>(null);
  const post = async (b: { status?: string; appliedAt?: string | null; notes?: string }) => { setErr(null); try { await api(`/api/applications/${jobId}`, "POST", b); if (b.status) celebrate(celebrationFor(status, b.status)); router.refresh(); } catch (e) { setErr((e as Error).message); } };
  return (
    <>
      <TableCell className="align-top whitespace-normal">
        <NativeSelect aria-label="Status" className="!w-40" value={status} onChange={(e) => post({ status: e.target.value })}>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}</NativeSelect>
        {err && <div className="text-xs text-red-700">{err}</div>}
      </TableCell>
      <TableCell className="align-top whitespace-normal"><Input aria-label="Applied date" type="date" className="!w-36" defaultValue={appliedAt} onBlur={(e) => e.target.value !== appliedAt && post({ appliedAt: e.target.value || null })} /></TableCell>
      <TableCell className="align-top whitespace-normal"><Input aria-label="Notes" className="min-w-56" value={n} onChange={(e) => setN(e.target.value)} onBlur={() => n !== notes && post({ notes: n })} /></TableCell>
    </>
  );
}
