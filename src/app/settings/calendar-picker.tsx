"use client";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { api } from "@/components/client";

/** Choose which Calendar (including shared ones) gets interview events. */
export function CalendarPicker() {
  const [cals, setCals] = useState<string[] | null>(null);
  const [selected, setSelected] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api<{ calendars: string[]; selected: string }>("/api/mail/calendars", "GET")
      .then((d) => {
        setCals(d.calendars);
        setSelected(d.selected);
      })
      .catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5">
      <CalendarDays className="size-4 text-muted-foreground" />
      <label htmlFor="interview-calendar" className="font-medium">Add interviews to</label>
      <select
        id="interview-calendar"
        data-testid="interview-calendar"
        disabled={!cals}
        value={selected}
        onChange={async (e) => {
          const name = e.target.value;
          setSelected(name);
          setMsg(null);
          try {
            setMsg({ ok: true, text: (await api<{ message: string }>("/api/mail/calendars", "POST", { name })).message });
          } catch (err) {
            setMsg({ ok: false, text: (err as Error).message });
          }
        }}
        className="h-8 rounded-full border bg-card px-3 text-sm"
      >
        {!cals && <option>Loading calendars…</option>}
        {cals && <option value="">First available calendar</option>}
        {cals?.map((c) => <option key={c} value={c}>{c.trim()}</option>)}
        {cals && selected && !cals.includes(selected) && <option value={selected}>{selected.trim()} (not found)</option>}
      </select>
      {msg && <span className={`text-xs ${msg.ok ? "text-success" : "text-danger"}`} role="status">{msg.text}</span>}
      <p className="w-full text-xs text-muted-foreground">Shared iCloud calendars show here if you can edit them. Events you add there are visible to everyone it&apos;s shared with.</p>
    </div>
  );
}
