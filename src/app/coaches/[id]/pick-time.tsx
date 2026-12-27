"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "cn";

/** Pick a day and a time, then look it over. A preview: it books nothing and saves nothing. */
export function PickTime({ name, price, minutes, days, times }: { name: string; price: number; minutes: number; days: { short: string; long: string }[]; times: string[] }) {
  const [day, setDay] = useState(0);
  const [time, setTime] = useState<string | null>(null);
  const [step, setStep] = useState<"pick" | "review" | "done">("pick");
  const [share, setShare] = useState({ goals: false, resume: false, practice: false });
  const [missing, setMissing] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) title.current?.focus(); }, [step]);
  const to = (s: typeof step) => { moved.current = true; setStep(s); };

  if (step === "done") {
    return (
      <Card id="times" className="gap-3 p-6">
        <h2 ref={title} tabIndex={-1} className="outline-none">That&apos;s how booking will work</h2>
        <p className="text-sm text-muted-foreground">This is a preview, so nothing was booked, shared or charged.</p>
        <div><Button variant="tertiary" onClick={() => { setTime(null); to("pick"); }}>Start over</Button></div>
      </Card>
    );
  }
  if (step === "review") {
    return (
      <Card id="times" className="gap-5 p-6">
        <h2 ref={title} tabIndex={-1} className="outline-none">Look it over</h2>
        <dl className="space-y-2 text-[15px]/6">
          <Fact k="Coach" v={name} /><Fact k="When" v={`${days[day].long}, ${time}`} /><Fact k="Length" v={`${minutes} minutes, by video`} /><Fact k="Price" v={`$${price}`} />
        </dl>
        <fieldset className="space-y-2.5">
          <legend className="mb-2 text-sm font-semibold">What can your coach see first?</legend>
          {([["goals", "What you're looking for"], ["resume", "Your resume"], ["practice", "Practice answers you choose"]] as const).map(([k, label]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 text-[15px]/6"><input type="checkbox" className="size-4 accent-primary" checked={share[k]} onChange={() => setShare({ ...share, [k]: !share[k] })} />{label}</label>
          ))}
          <p className="text-sm text-muted-foreground">Nothing is shared unless you tick it.</p>
        </fieldset>
        <div className="flex flex-wrap gap-2"><Button onClick={() => to("done")}>Finish the preview</Button><Button variant="tertiary" onClick={() => to("pick")}>Change the time</Button></div>
      </Card>
    );
  }
  return (
    <Card id="times" className="scroll-mt-6 gap-5 p-6">
      <div><h2 ref={title} tabIndex={-1} className="outline-none">Pick a time</h2><p className="text-sm text-muted-foreground">${price} for {minutes} minutes. These are example times.</p></div>
      <Options legend="Day" name="day" options={days.map((d) => d.short)} value={days[day].short} onPick={(v) => { setDay(days.findIndex((d) => d.short === v)); setTime(null); }} />
      <Options legend="Time" name="time" options={times} value={time} onPick={(v) => { setTime(v); setMissing(false); }} />
      {missing && <p role="alert" className="text-sm text-danger">Pick a time to go on.</p>}
      <Button onClick={() => (time ? to("review") : setMissing(true))}>Continue</Button>
    </Card>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
}

function Options({ legend, name, options, value, onPick }: { legend: string; name: string; options: string[]; value: string | null; onPick: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o} className={cn("cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring", o === value ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-ring")}>
            <input type="radio" name={name} className="sr-only" checked={o === value} onChange={() => onPick(o)} />{o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
