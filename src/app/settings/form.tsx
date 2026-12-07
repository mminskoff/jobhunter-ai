"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";
import type { AppSettings } from "@/lib/settings";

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
      <section className="card p-4 space-y-3">
        <h2>Match weights</h2>
        <p className="text-xs text-zinc-500">Relative weights (total {total}; they’re normalized). Unknown compensation/location is excluded rather than penalized.</p>
        <div className="grid grid-cols-3 gap-3">
          {(Object.keys(s.weights) as (keyof AppSettings["weights"])[]).map((k) => (
            <div key={k}><label className="label" htmlFor={`w-${k}`}>{k}</label><input id={`w-${k}`} type="number" min={0} className="input" value={s.weights[k]} onChange={(e) => setS({ ...s, weights: { ...s.weights, [k]: Number(e.target.value) } })} /></div>
          ))}
        </div>
      </section>
      <section className="card p-4 space-y-3">
        <h2>Seniority preference</h2>
        <p className="text-xs text-zinc-500">Fit score (0–100) per level. Defaults prioritize Senior/Staff/Principal/Lead IC roles and deprioritize people management.</p>
        <div className="grid grid-cols-5 gap-3">
          {Object.entries(s.seniorityFit).map(([k, v]) => (
            <div key={k}><label className="label" htmlFor={`s-${k}`}>{k}</label><input id={`s-${k}`} type="number" min={0} max={100} className="input" value={v} onChange={(e) => setS({ ...s, seniorityFit: { ...s.seniorityFit, [k]: Number(e.target.value) } })} /></div>
          ))}
        </div>
      </section>
      <section className="card p-4 space-y-3">
        <h2>Search terms (role families)</h2>
        <p className="text-xs text-zinc-500">One title phrase per line. Matching ignores word order and normalizes synonyms (Sr.→Senior, User Experience→UX, designer/design). Earlier families take precedence.</p>
        {s.roles.families.map((f, i) => (
          <div key={f.id} className="grid grid-cols-[200px_1fr] gap-3">
            <input aria-label={`Family ${i + 1} label`} className="input" value={f.label} onChange={(e) => { const fam = [...s.roles.families]; fam[i] = { ...f, label: e.target.value }; setS({ ...s, roles: { ...s.roles, families: fam } }); }} />
            <textarea aria-label={`${f.label} terms`} className="input h-24 font-mono text-xs" value={lines(f.terms)} onChange={(e) => { const fam = [...s.roles.families]; fam[i] = { ...f, terms: unlines(e.target.value) }; setS({ ...s, roles: { ...s.roles, families: fam } }); }} />
          </div>
        ))}
        <div><label className="label" htmlFor="exclude">Exclude titles containing</label><textarea id="exclude" className="input h-24 font-mono text-xs" value={lines(s.roles.excludeTerms)} onChange={(e) => setS({ ...s, roles: { ...s.roles, excludeTerms: unlines(e.target.value) } })} /></div>
      </section>
      <section className="card p-4 space-y-3">
        <h2>Priority domains, compensation & location</h2>
        <div><label className="label" htmlFor="domains">Priority domains (one per line)</label><textarea id="domains" className="input h-24" value={lines(s.priorityDomains)} onChange={(e) => setS({ ...s, priorityDomains: unlines(e.target.value) })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="ref">Compensation reference (previous TC)</label><input id="ref" type="number" className="input" value={s.compensation.reference} onChange={(e) => setS({ ...s, compensation: { ...s.compensation, reference: Number(e.target.value) } })} /></div>
          <div><label className="label" htmlFor="floor">Soft floor (base max below this scores low, never rejected)</label><input id="floor" type="number" className="input" value={s.compensation.floor} onChange={(e) => setS({ ...s, compensation: { ...s.compensation, floor: Number(e.target.value) } })} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="home">Home state (for remote eligibility)</label><input id="home" className="input" value={s.location.homeState} onChange={(e) => setS({ ...s, location: { ...s.location, homeState: e.target.value } })} /></div>
          <label className="flex items-center gap-2 text-sm mt-5"><input type="checkbox" checked={s.location.acceptUsRemote} onChange={(e) => setS({ ...s, location: { ...s.location, acceptUsRemote: e.target.checked } })} /> Accept US-remote roles</label>
        </div>
        <div><label className="label" htmlFor="places">Preferred on-site/hybrid places (one per line)</label><textarea id="places" className="input h-24" value={lines(s.location.preferredPlaces)} onChange={(e) => setS({ ...s, location: { ...s.location, preferredPlaces: unlines(e.target.value) } })} /></div>
      </section>
      <section className="card p-4 space-y-3">
        <h2>Application pre-fill</h2>
        <p className="text-xs text-zinc-500">Name, email, phone and website come from your resume. These optional extras are filled in too when a form asks for them. Leave blank to skip. Work authorization, sponsorship, salary and demographic questions are never filled; you answer those.</p>
        <div className="grid grid-cols-2 gap-3">
          {([
            ["linkedin", "LinkedIn URL", "https://www.linkedin.com/in/…"],
            ["github", "GitHub URL", "https://github.com/…"],
            ["location", "Your location", "City, ST"],
            ["currentCompany", "Current or most recent company", ""],
          ] as const).map(([k, label, ph]) => (
            <div key={k}><label className="label" htmlFor={`ap-${k}`}>{label}</label><input id={`ap-${k}`} className="input" placeholder={ph} value={s.applicant[k]} onChange={(e) => setS({ ...s, applicant: { ...s.applicant, [k]: e.target.value } })} /></div>
          ))}
        </div>
      </section>
      <ErrorNote text={err} />
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" onClick={() => save(s)}>Save & rescore all jobs</button>
        <button className="btn" onClick={() => window.confirm("Reset all settings to defaults?") && save({ ...s, reset: true })}>Reset to defaults</button>
      </div>
    </div>
  );
}
