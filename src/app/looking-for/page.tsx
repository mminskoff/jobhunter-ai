import { redirect } from "next/navigation";
import { PageHeader } from "@/components/common";
import { INDUSTRIES, OTHER_INDUSTRY } from "@/lib/profiles/industries";
import { industriesOf } from "@/lib/profiles/search";
import { getSettings } from "@/lib/settings";
import { SearchForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "What you're looking for · Sprung Back" };

export default async function LookingForPage() {
  const s = await getSettings();
  // The original design profile is tuned by hand in Settings.
  if (s.track.kind !== "general") redirect("/settings#search-terms");
  const t = s.track;
  return (
    <div className="max-w-3xl">
      <PageHeader title="What you're looking for" description="Change anything here, any time. We'll re-rank your jobs and search again. Jobs you've applied to stay in Applications." />
      <SearchForm
        fields={[...INDUSTRIES, OTHER_INDUSTRY]}
        initial={{ industry: t.industry, industries: industriesOf(t), roles: t.roles, levels: t.levels ?? [], near: t.near, radiusMiles: t.radiusMiles, workTypes: t.workTypes, schedule: t.schedule, pay: t.pay, years: t.years ?? 0, limits: t.limits ?? [], specifics: t.specifics, avoid: s.roles.excludeTerms }}
      />
    </div>
  );
}
