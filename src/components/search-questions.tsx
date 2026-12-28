"use client";
/* Questions asked both in the welcome setup and on "What you're looking for". */
import { LEVEL_LABELS, PICKABLE_LEVELS } from "@/lib/roles";
import { LIMITS } from "@/lib/profiles/limits";
import type { Pay } from "@/lib/profiles/pay";
import { FieldGroup, FormField } from "./form-field";
import { Chip, Segmented, toggle } from "./pickers";
import { Input } from "./ui/input";

const HIGHER = PICKABLE_LEVELS.slice(PICKABLE_LEVELS.indexOf("senior"));

export function LevelQuestion({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const pick = (want: (l: string) => boolean) => onChange(PICKABLE_LEVELS.filter(want));
  const quick = "text-[13px]/5 font-medium text-primary hover:underline";
  return (
    <FieldGroup title="Level" required={false} hint="Pick all that fit, or none for any level. Jobs at other levels are hidden. Jobs that don't say a level still show.">
      <div className="space-y-3" data-testid="levels-question">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <button type="button" className={quick} onClick={() => pick((l) => (HIGHER as string[]).includes(l))}>Senior and higher</button>
          {value.length > 0 && <button type="button" className={quick} onClick={() => onChange([])}>Clear levels</button>}
        </div>
        <div className="flex flex-wrap gap-2">{PICKABLE_LEVELS.map((l) => <Chip key={l} on={value.includes(l)} onClick={() => pick((x) => (x === l ? !value.includes(x) : value.includes(x)))}>{LEVEL_LABELS[l]}</Chip>)}</div>
      </div>
    </FieldGroup>
  );
}

export function YearsQuestion({ value, onChange, fromResume }: { value: number; onChange: (v: number) => void; fromResume?: boolean }) {
  return (
    <FormField label="Years of experience" required={false} hint={`${fromResume ? "Worked out from your resume. Change it if it's off. " : ""}Jobs that ask for a lot more or a lot less rank lower.`}>
      {(c) => <Input {...c} type="number" min={0} max={60} inputMode="numeric" value={value || ""} onChange={(e) => onChange(Math.min(60, Math.max(0, Math.round(Number(e.target.value)) || 0)))} className="w-24" />}
    </FormField>
  );
}

export function PayQuestion({ value, onChange, error }: { value: Pay; onChange: (v: Pay) => void; error?: string }) {
  const box = (key: "min" | "max", label: string, testId: string) => (
    <div className="relative w-32">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>$</span>
      <Input type="number" min={0} inputMode="decimal" value={value[key] || ""} onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) || 0 })} aria-label={label} className="pl-6" data-testid={testId} />
    </div>
  );
  return (
    <FieldGroup title="Pay range" required={false} error={error} hint={`The lowest you'd take, and what you're hoping for. Before tax, numbers only. For example, ${value.period === "hour" ? "25 to 35" : "60000 to 80000"}. Jobs that don't list pay aren't marked down.`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">{box("min", "Lowest pay in dollars", "wiz-pay")}<span className="text-sm text-muted-foreground">to</span>{box("max", "Pay you're hoping for in dollars", "wiz-pay-max")}</div>
        <Segmented label="Pay period" value={value.period} onChange={(period) => onChange({ ...value, period })} options={[{ value: "hour", label: "per hour" }, { value: "year", label: "per year" }]} />
      </div>
    </FieldGroup>
  );
}

export function LimitsQuestion({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <FieldGroup title="Requirements that don't work for you" required={false} hint="Jobs that clearly ask for one of these rank lower, and we say why.">
      <div className="flex flex-wrap gap-2" data-testid="limits">{LIMITS.map((l) => <Chip key={l.id} on={value.includes(l.id)} onClick={() => onChange(toggle(value, l.id))}>{l.label}</Chip>)}</div>
    </FieldGroup>
  );
}
