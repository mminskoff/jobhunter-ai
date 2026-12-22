"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { RequiredTag } from "@/components/form-field";
import type { AppSettings, SelfIdAnswers } from "@/lib/settings";

const SELF_ID: [keyof SelfIdAnswers, string, [string, string][]][] = [
  ["gender", "Gender", [["male", "Male"], ["female", "Female"], ["nonbinary", "Non-binary"], ["decline", "Decline to answer"]]],
  ["race", "Race / ethnicity", [["white", "White"], ["black", "Black or African American"], ["asian", "Asian"], ["hispanic", "Hispanic or Latino"], ["native", "American Indian or Alaska Native"], ["pacific", "Native Hawaiian or Pacific Islander"], ["two", "Two or more races"], ["decline", "Decline to answer"]]],
  ["hispanic", "Hispanic or Latino?", [["no", "No"], ["yes", "Yes"], ["decline", "Decline to answer"]]],
  ["veteran", "Veteran status", [["not", "Not a protected veteran"], ["protected", "Protected veteran"], ["decline", "Decline to answer"]]],
  ["disability", "Disability", [["no", "No disability"], ["yes", "Yes, I have a disability"], ["decline", "Decline to answer"]]],
];

/** Plain names for the setting keys. */
const NAMES: Record<string, string> = { role: "Role", skills: "Skills", seniority: "Seniority", domain: "Industry", compensation: "Pay", location: "Location" };
const nice = (k: string) => NAMES[k] ?? k.replace(/[_-]/g, " ").replace(/^./, (x) => x.toUpperCase());

const lines = (a: string[]) => a.join("\n");
const unlines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function SettingsForm({ initial }: { initial: AppSettings }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async (body: object) => {
    setErr(null); setMsg(null);
    try { const r = await api<{ rescored: number; settings: AppSettings }>("/api/settings", "PUT", body); setS(r.settings); setMsg(`Saved. Rescored ${r.rescored} jobs.`); router.refresh(); }
    catch (e) { setErr((e as Error).message); }
  };
  const total = Object.values(s.weights).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-3">
        <h2>Match weights</h2>
        <p className="text-xs text-stone-500">Relative weights (total {total}; they’re normalized). Unknown compensation/location is excluded rather than penalized.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(Object.keys(s.weights) as (keyof AppSettings["weights"])[]).map((k) => (
            <div key={k}><Label htmlFor={`w-${k}`} className="mb-1.5 text-[13px]">{nice(k)}</Label><Input id={`w-${k}`} type="number" min={0} value={s.weights[k]} onChange={(e) => setS({ ...s, weights: { ...s.weights, [k]: Number(e.target.value) } })} /></div>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-3">
        <h2>Seniority preference</h2>
        <p className="text-xs text-stone-500">Fit score (0–100) per level. Defaults prioritize Senior/Staff/Principal/Lead IC roles and deprioritize people management.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {Object.entries(s.seniorityFit).map(([k, v]) => (
            <div key={k}><Label htmlFor={`s-${k}`} className="mb-1.5 text-[13px]">{nice(k)}</Label><Input id={`s-${k}`} type="number" min={0} max={100} value={v} onChange={(e) => setS({ ...s, seniorityFit: { ...s.seniorityFit, [k]: Number(e.target.value) } })} /></div>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-3">
        <h2>Search terms (role families)</h2>
        <p className="text-xs text-stone-500">One title phrase per line. Matching ignores word order and normalizes synonyms (Sr.→Senior, User Experience→UX, designer/design). Earlier families take precedence.</p>
        {s.roles.families.map((f, i) => (
          <div key={f.id} className="space-y-3 rounded-xl border p-3">
            <div className="max-w-xs"><Label htmlFor={`fam-${i}`} className="mb-1.5 text-[13px]">Group {i + 1} name</Label><Input id={`fam-${i}`} value={f.label} onChange={(e) => { const fam = [...s.roles.families]; fam[i] = { ...f, label: e.target.value }; setS({ ...s, roles: { ...s.roles, families: fam } }); }} /></div>
            <div><Label htmlFor={`terms-${i}`} className="mb-1.5 text-[13px]">Job titles, one per line</Label><Textarea id={`terms-${i}`} className="h-24 font-mono text-xs" value={lines(f.terms)} onChange={(e) => { const fam = [...s.roles.families]; fam[i] = { ...f, terms: unlines(e.target.value) }; setS({ ...s, roles: { ...s.roles, families: fam } }); }} /></div>
          </div>
        ))}
        <div><Label htmlFor="exclude" className="mb-1.5 text-[13px] text-foreground">Skip job titles with these words, one per line</Label><Textarea id="exclude" className="h-24 font-mono text-xs" value={lines(s.roles.excludeTerms)} onChange={(e) => setS({ ...s, roles: { ...s.roles, excludeTerms: unlines(e.target.value) } })} /></div>
      </section>
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-3">
        <h2>Priority domains, compensation & location</h2>
        <div><Label htmlFor="domains" className="mb-1.5 text-[13px] text-foreground">Priority domains (one per line)</Label><Textarea id="domains" className="h-24" value={lines(s.priorityDomains)} onChange={(e) => setS({ ...s, priorityDomains: unlines(e.target.value) })} /></div>
        <div className="space-y-4">
          <div className="max-w-xs"><Label htmlFor="ref" className="mb-1.5 text-[13px] text-foreground">Your previous total pay</Label><p className="mb-1.5 text-xs text-muted-foreground">Dollars per year</p><Input id="ref" type="number" value={s.compensation.reference} onChange={(e) => setS({ ...s, compensation: { ...s.compensation, reference: Number(e.target.value) } })} /></div>
          <div className="max-w-xs"><Label htmlFor="floor" className="mb-1.5 text-[13px] text-foreground">Lowest base pay you&apos;d like</Label><p className="mb-1.5 text-xs text-muted-foreground">Dollars per year. Jobs under this rank lower but still show.</p><Input id="floor" type="number" value={s.compensation.floor} onChange={(e) => setS({ ...s, compensation: { ...s.compensation, floor: Number(e.target.value) } })} /></div>
        </div>
        <div className="space-y-4">
          <div className="max-w-xs"><Label htmlFor="home" className="mb-1.5 text-[13px] text-foreground">Home state</Label><p className="mb-1.5 text-xs text-muted-foreground">Used to check which remote jobs you can take.</p><Input id="home" value={s.location.homeState} onChange={(e) => setS({ ...s, location: { ...s.location, homeState: e.target.value } })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.location.acceptUsRemote} onChange={(e) => setS({ ...s, location: { ...s.location, acceptUsRemote: e.target.checked } })} /> Accept US-remote roles</label>
        </div>
        <div><Label htmlFor="places" className="mb-1.5 text-[13px] text-foreground">Preferred on-site/hybrid places (one per line)</Label><Textarea id="places" className="h-24" value={lines(s.location.preferredPlaces)} onChange={(e) => setS({ ...s, location: { ...s.location, preferredPlaces: unlines(e.target.value) } })} /></div>
      </section>
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-3">
        <h2>Application pre-fill</h2>
        <p className="text-xs text-stone-500">Name, email, phone and website come from your resume. These optional extras are filled in too when a form asks for them. Leave blank to skip. Work authorization, sponsorship, salary and consent questions are never filled; you answer those.</p>
        <div className="max-w-md space-y-4">
          {([
            ["linkedin", "LinkedIn link", "Starts with https://www.linkedin.com/in/"],
            ["github", "GitHub link", "Starts with https://github.com/"],
            ["location", "Your location", "City and state. For example, Austin, TX."],
            ["currentCompany", "Current or most recent company", ""],
            ["address", "Street address", "Workday applications ask for this."],
            ["postalCode", "ZIP code", ""],
          ] as const).map(([k, label, ph]) => (
            <div key={k}><Label htmlFor={`ap-${k}`} className="mb-1.5 text-[13px] text-foreground">{label}<RequiredTag required={false} /></Label>{ph && <p id={`ap-${k}-hint`} className="mb-1.5 text-xs text-muted-foreground">{ph}</p>}<Input id={`ap-${k}`} aria-describedby={ph ? `ap-${k}-hint` : undefined} value={s.applicant[k] ?? ""} onChange={(e) => setS({ ...s, applicant: { ...s.applicant, [k]: e.target.value } })} /></div>
          ))}
        </div>
        <div className="border-t pt-3">
          <h3 className="text-sm font-medium">Voluntary self-identification</h3>
          <p className="mb-2 text-xs text-stone-500">Optional. Fill answers these questions with what you choose here; anything left on &ldquo;Leave for me&rdquo; stays for you. Stored only on this computer. You still review every form before you submit.</p>
          <div className="max-w-md space-y-4">
            {SELF_ID.map(([k, label, opts]) => (
              <div key={k}>
                <Label htmlFor={`sid-${k}`} className="mb-1.5 text-[13px] text-foreground">{label}</Label>
                <select id={`sid-${k}`} className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={s.applicant.selfId[k]}
                  onChange={(e) => setS({ ...s, applicant: { ...s.applicant, selfId: { ...s.applicant.selfId, [k]: e.target.value } } })}>
                  <option value="">Leave for me</option>
                  {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      </section>
      <ErrorNote text={err} />
      {msg && <p role="status" className="text-sm text-emerald-700">{msg}</p>}
      <div className="flex gap-2">
        <Button onClick={() => save(s)}>Save & rescore all jobs</Button>
        <Button variant="ghost" onClick={() => window.confirm("Reset all settings to defaults? Your current choices will be lost.") && save({ ...s, reset: true })}>Reset to defaults</Button>
      </div>
    </div>
  );
}
