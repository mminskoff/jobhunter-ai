"use client";
/* Location field with suggestions. People can pick one with the mouse, a finger or the arrow keys, or keep
   typing their own answer: the list only helps, it never blocks (WAI-ARIA combobox pattern). */
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import type { ControlProps } from "./form-field";

export function PlaceInput({ control, value, onChange, onBlur, className, ...rest }: {
  control: ControlProps;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  className?: string;
  "data-testid"?: string;
}) {
  const [items, setItems] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const listId = `${control.id}-list`;
  const showing = open && items.length > 0;

  const close = () => {
    clearTimeout(timer.current);
    latest.current++; // drop any answer still on its way
    setOpen(false);
    setActive(-1);
  };
  const look = (q: string) => {
    clearTimeout(timer.current);
    const mine = ++latest.current;
    setActive(-1);
    if (q.trim().length < 2) { setItems([]); setOpen(false); return; }
    timer.current = setTimeout(async () => {
      const found: string[] = await fetch(`/api/places?q=${encodeURIComponent(q.trim())}`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
      if (mine !== latest.current) return;
      setItems(found);
      setOpen(true);
    }, 120);
  };
  const pick = (label: string) => { onChange(label); close(); };

  return (
    <div className={cn("relative", className)}>
      <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        {...control}
        {...rest}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={listId}
        aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="pl-9"
        onChange={(e) => { onChange(e.target.value); look(e.target.value); }}
        onBlur={() => { close(); onBlur?.(); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !showing) { e.preventDefault(); look(value); return; }
          if (!showing) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((active + 1) % items.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active <= 0 ? items.length - 1 : active - 1); }
          else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(items[active]); }
          else if (e.key === "Escape") { e.preventDefault(); close(); }
        }}
      />
      <ul id={listId} role="listbox" aria-label="Places" hidden={!showing} className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
        {items.map((label, i) => (
          <li
            key={label}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keeps focus in the field, so leaving-the-field checks don't run before the pick.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(label)}
            onMouseMove={() => setActive(i)}
            className={cn("flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-[14px] sm:min-h-9", i === active && "bg-accent text-accent-foreground")}
          >
            {label}
          </li>
        ))}
      </ul>
      <span role="status" className="sr-only">{showing ? `${items.length} ${items.length === 1 ? "place" : "places"} found. Use the arrow keys to choose.` : ""}</span>
    </div>
  );
}
