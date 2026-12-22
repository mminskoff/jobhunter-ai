"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { celebrate, type CelebrationKind } from "@/lib/celebrate";

export async function api<T = unknown>(url: string, method = "POST", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error || data?.problems?.join(" ") || `Request failed (${r.status})`);
  return data as T;
}

/** Button that POSTs to an endpoint, shows result/error, and refreshes server data. */
export function ActionButton({
  url, body, label, busyLabel, className, variant = "outline", onDone, confirm: confirmMsg, testId, celebration,
}: {
  url: string; body?: unknown; label: string; busyLabel?: string; className?: string; variant?: "default" | "outline" | "destructive" | "secondary" | "ghost";
  onDone?: (data: unknown) => void; confirm?: string; testId?: string;
  /** Plays when it works. */
  celebration?: CelebrationKind;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant={variant}
        data-testid={testId}
        className={className}
        disabled={busy}
        onClick={async () => {
          if (confirmMsg && !window.confirm(confirmMsg)) return;
          setBusy(true);
          setMsg(null);
          try {
            const d = await api<Record<string, unknown>>(url, "POST", body ?? {});
            if (d && typeof d.message === "string") setMsg({ ok: true, text: d.message });
            onDone?.(d);
            celebrate(celebration ?? null);
            router.refresh();
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? busyLabel ?? "Working…" : label}
      </Button>
      {msg && <span className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`} role="status">{msg.text}</span>}
    </span>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{text}</div>;
}
