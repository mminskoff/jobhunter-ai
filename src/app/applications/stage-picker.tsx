"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { NativeSelect } from "@/components/ui/native-select";

/** Opens one stage right away. `value` is the address it stands for, so links to a stage keep working. */
export function StagePicker({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="stage" className="shrink-0 text-sm text-muted-foreground">Stage</label>
      <NativeSelect id="stage" value={shown} onChange={(e) => { const v = e.target.value; start(() => { setShown(v); router.push(v || "/applications", { scroll: false }); }); }} className="h-11 md:h-9">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </NativeSelect>
    </div>
  );
}
