"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ErrorNote } from "./client";

interface ScanResult {
  checked: number;
  jobMail: number;
  added: number;
  interviews: number;
  rejections: number;
  calendarAdded: number;
  notes: string[];
}

export function CheckEmailButton({ lastScan }: { lastScan: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ScanResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <div className="flex flex-col items-start gap-1.5 lg:items-end">
      <Button
        size="sm"
        variant="secondary"
        data-testid="check-email"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          setRes(null);
          try {
            setRes(await api<ScanResult>("/api/mail/scan"));
            router.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Mail className="size-3.5" /> {busy ? "Checking email…" : "Check email"}
      </Button>
      {res ? (
        <span className="text-xs text-muted-foreground" role="status">
          {res.added ? `${plural(res.added, "new job email")}` : "No new job email"}
          {res.interviews ? ` · ${plural(res.interviews, "interview")}` : ""}
          {res.rejections ? ` · ${plural(res.rejections, "rejection")}` : ""}
          {res.calendarAdded ? ` · ${res.calendarAdded} added to Calendar` : ""}
          {res.notes.length ? ` · ${res.notes.join(" ")}` : ""}
        </span>
      ) : (
        lastScan && <span className="text-xs text-muted-foreground">Last checked {new Date(lastScan).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</span>
      )}
      {err && <div className="max-w-sm"><ErrorNote text={err} /></div>}
    </div>
  );
}
