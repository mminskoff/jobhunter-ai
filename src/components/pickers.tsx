"use client";
/* Ways to pick answers, shared by the welcome steps and "What you're looking for". */
import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { cn } from "cn";
import { FormField } from "./form-field";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function Chip({ on, onClick, children, removable }: { on: boolean; onClick: () => void; children: React.ReactNode; removable?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all",
        on ? "border-primary bg-primary text-primary-foreground shadow-[0_1px_6px_-1px_rgb(107_78_255/0.45)]" : "border-stone-200 bg-white text-foreground hover:border-stone-300 hover:bg-stone-50",
      )}
    >
      {on && !removable && <Check className="size-3.5" />}
      {children}
      {removable && <X className="size-3.5 opacity-80" />}
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-stone-100 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all", value === o.value ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function AddTag({ label, hint, onAdd }: { label: string; hint?: string; /** Return a message to explain why it wasn't added. */ onAdd: (v: string) => string | void }) {
  const [v, setV] = useState("");
  const [error, setError] = useState<string>();
  const add = () => {
    const problem = v.trim() ? onAdd(v.trim()) : "Type something first, then press Add.";
    setError(problem || undefined);
    if (!problem) setV("");
  };
  return (
    <FormField label={label} hint={hint} error={error} className="max-w-sm">
      {(c) => (
        <div className="flex items-center gap-2">
          <Input {...c} value={v} onChange={(e) => { setV(e.target.value); setError(undefined); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); add(); } }} className="h-9 rounded-full bg-white" />
          <Button type="button" variant="outline" size="sm" onClick={add}><Plus /> Add</Button>
        </div>
      )}
    </FormField>
  );
}

export const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
