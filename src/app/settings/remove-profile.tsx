"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Removes the current (non-original) profile. Its files move to storage/archive, so it can be restored by hand. */
export function RemoveProfile({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    const res = await fetch("/api/profiles/archive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    setBusy(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  };
  return (
    <section className="space-y-2 rounded-2xl border bg-card p-4 text-sm text-card-foreground shadow-card" aria-label="Remove profile">
      <h2>Remove this profile</h2>
      <p className="text-muted-foreground">Takes {name} out of the profile list and switches back to the original profile. Its jobs, resume and settings move to <code>storage/archive</code>; nothing is deleted.</p>
      {confirming ? (
        <div className="flex items-center gap-2">
          <Button variant="destructive" size="sm" onClick={remove} disabled={busy}>Yes, remove {name}</Button>
          <Button variant="tertiary" size="sm" onClick={() => setConfirming(false)}>Cancel</Button>
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>Remove profile…</Button>
      )}
    </section>
  );
}
