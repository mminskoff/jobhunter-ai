import Link from "next/link";
import { CopyText } from "./copy";
import { SearchNow } from "@/components/search-now";
import { adzunaConfigured, adzunaState } from "@/lib/scout/adzuna";
import type { AppSettings } from "@/lib/settings";
import { industryById } from "@/lib/profiles/industries";
import { hostedMode } from "@/lib/profiles/registry";

/** Where this profile's jobs come from, and what it's searching for. */
export async function JobSources({ s }: { s: AppSettings }) {
  const general = s.track.kind === "general";
  const st = await adzunaState();
  const on = adzunaConfigured();
  // Visitors to the hosted copy can't add keys, so they only see that it's paused.
  const hosted = hostedMode();
  return (
    <section id="job-sources" className="scroll-mt-4 space-y-3 rounded-2xl border bg-card p-4 text-sm text-card-foreground shadow-card" aria-label="Job sources">
      <div className="flex items-start justify-between gap-3">
        <h2>Job sources</h2>
        <SearchNow />
      </div>
      {general && (
        <div className="rounded-xl bg-muted/60 px-3 py-2.5 text-[13px]">
          <b className="font-medium">Searching for:</b> {s.track.roles.join(", ")} · {(s.track.industries?.length ? s.track.industries : [s.track.industry]).map((id) => industryById(id).label).join(", ")}
          {s.track.near && <> · within {s.track.radiusMiles} mi of {s.track.near}</>}
          {s.track.specifics.length > 0 && <> · has {s.track.specifics.join(", ")}</>}{" "}
          <Link href="/looking-for" className="font-medium text-primary hover:underline">Change</Link>
        </div>
      )}
      <ul className="space-y-2">
        <li>
          <b>Company job boards</b> (Greenhouse, Lever, Ashby, Workday and more):{" "}
          <span className="text-emerald-700">on</span>
        </li>
        <li>
          <b>Adzuna job search</b> (local jobs from shops, dealerships, clinics and more):{" "}
          {on ? <span className="text-emerald-700">connected</span> : <span>{hosted ? "paused for now" : "not connected"}</span>}
          {st && (on || !hosted) && <span className="block text-xs text-muted-foreground">Last run {new Date(st.at).toLocaleString()}: {st.message}</span>}
          {!general && on && <span className="block text-xs text-muted-foreground">Used by profiles for other fields; this profile uses the design matcher and company boards.</span>}
        </li>
      </ul>
      {!on && !hosted && (
        <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <li>Sign up for a free developer key at <CopyText text="https://developer.adzuna.com" /> (free, rate-limited).</li>
          <li>Open <code>.env</code> in the project folder and add two lines yourself: <code>ADZUNA_APP_ID=</code> and <code>ADZUNA_APP_KEY=</code> with the values Adzuna shows you.</li>
          <li>Restart the app (or run <code>npm run app:update</code>), then click <b>Search now</b>.</li>
        </ol>
      )}
    </section>
  );
}
