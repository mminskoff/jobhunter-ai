"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

type State = { running: boolean; total?: number; done?: number; current?: string; newJobs?: number };

/** Runs every job source for this profile (Adzuna and/or company boards) and shows progress. */
/** `updated`: when the last search finished, already worded (e.g. "3 hours ago"), shown when idle.
    `textFirst`: the words go before the button, so other buttons can sit right next to it. On phones they get their own line. */
export function SearchNow({ label = "Search now", watch = false, updated, textFirst = false }: { label?: string; watch?: boolean; updated?: string; textFirst?: boolean }) {
  const router = useRouter();
  const [s, setS] = useState<State>({ running: false });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let stop = false;
    const poll = async () => {
      const st = (await fetch("/api/companies/refresh-all").then((r) => r.json()).catch(() => ({ running: false }))) as State;
      if (stop) return;
      setS(st);
      if (st.running) {
        router.refresh();
        t = setTimeout(poll, 2500);
      }
    };
    if (watch || s.running) poll();
    return () => {
      stop = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start polling once, or when a run starts
  }, [watch, s.running]);
  const start = async () => {
    const st = (await fetch("/api/companies/refresh-all", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.json())) as State;
    setS({ ...st, running: true });
  };
  const text = s.running ? s.current : typeof s.newJobs === "number" && s.total ? `Updated ${updated ?? "just now"} · ${s.newJobs} new ${s.newJobs === 1 ? "job" : "jobs"}` : updated ? `Updated ${updated}` : null;
  const words = text && <span className={`text-xs text-muted-foreground ${textFirst ? "basis-full sm:basis-auto" : ""}`} data-testid={s.running ? undefined : "last-search"}>{text}</span>;
  return (
    <span className={textFirst ? "contents" : "inline-flex flex-wrap items-center gap-2"}>
      {textFirst && words}
      <Button size="sm" onClick={start} disabled={s.running} data-testid="search-now">
        {s.running ? <><Loader2 className="animate-spin" /> Searching {s.done ?? 0}/{s.total ?? "…"}</> : <><Search /> {label}</>}
      </Button>
      {!textFirst && words}
    </span>
  );
}
