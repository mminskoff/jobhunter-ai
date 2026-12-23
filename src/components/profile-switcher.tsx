"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { cn } from "cn";

export interface SwitcherProfile {
  id: string;
  name: string;
  headline?: string;
}

const TONES = ["bg-violet-100 text-violet-700", "bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-800", "bg-rose-100 text-rose-700"];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function Avatar({ p, i, size = "size-8" }: { p: SwitcherProfile; i: number; size?: string }) {
  return <span className={cn("grid shrink-0 place-items-center rounded-full text-[12px] font-semibold", size, TONES[i % TONES.length])}>{initials(p.name)}</span>;
}

/** `locked`: the hosted copy shows only your own profile, with no menu. */
export function ProfileSwitcher({ profiles, activeId, locked = false }: { profiles: SwitcherProfile[]; activeId: string; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const activeIndex = Math.max(0, profiles.findIndex((p) => p.id === activeId));
  const active = profiles[activeIndex];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = async (id: string) => {
    if (id === activeId) return setOpen(false);
    setSwitching(id);
    const res = await fetch("/api/profiles/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    setSwitching(null);
    setOpen(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  };

  if (!active) return null;
  if (locked)
    return (
      <Link href="/profile" className="mb-3 flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-sidebar-accent/70" data-testid="profile-switcher">
        <Avatar p={active} i={0} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium text-foreground">{active.name}</span>
          {active.headline && <span className="block truncate text-[11px] text-muted-foreground">{active.headline}</span>}
        </span>
      </Link>
    );
  return (
    <div ref={ref} className="relative mb-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="listbox"
        data-testid="profile-switcher"
        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-sidebar-accent/70"
      >
        <Avatar p={active} i={activeIndex} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium text-foreground">{active.name}</span>
          {active.headline && <span className="block truncate text-[11px] text-muted-foreground">{active.headline}</span>}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div role="listbox" aria-label="Profiles" className="absolute inset-x-0 top-full z-50 mt-1 rounded-xl border bg-card p-1 shadow-lg animate-in fade-in slide-in-from-top-1 duration-150">
          <Link href="/profile" onClick={() => setOpen(false)} className="block rounded-lg px-2.5 py-2 text-[13px] hover:bg-accent">View my profile</Link>
          <div className="my-1 border-t" />
          <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Profiles</div>
          {profiles.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={p.id === activeId}
              onClick={() => choose(p.id)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-accent"
            >
              <Avatar p={p} i={i} size="size-7" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-medium">{p.name}</span>
                {p.headline && <span className="block truncate text-[11px] text-muted-foreground">{p.headline}</span>}
              </span>
              {switching === p.id ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : p.id === activeId && <Check className="size-3.5 text-primary" />}
            </button>
          ))}
          <div className="my-1 border-t" />
          <Link href="/welcome" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-accent" data-testid="add-profile">
            <span className="grid size-7 place-items-center rounded-full border border-dashed text-muted-foreground"><Plus className="size-3.5" /></span>
            Add a profile
          </Link>
        </div>
      )}
    </div>
  );
}
