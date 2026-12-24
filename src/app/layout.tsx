import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import { loadFollowUpFlags } from "@/lib/apps/flags";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getSettings, llmConfigured } from "@/lib/settings";
import { Bounce } from "@/components/bounce/bounce";
import { Celebrations } from "@/components/celebrations";
import { previewOn } from "@/lib/preview";
import { spendSummary, usd } from "@/lib/spend";
import { clientFor } from "@/lib/db";
import { DEFAULT_PROFILE_ID, currentAccount, currentProfileId, hostedMode, otherProfiles } from "@/lib/profiles/registry";
import { accountsOn } from "@/lib/accounts/supabase";
import type { MasterProfile } from "@/lib/types";

/** The original profile is named by its resume; others by what they entered in onboarding. */
async function profileList(active: string) {
  // Hosted testers only ever see their own profile.
  if (hostedMode()) return otherProfiles().filter((p) => p.id === active).map((p) => ({ id: p.id, name: p.name, headline: p.headline }));
  const row = await clientFor(DEFAULT_PROFILE_ID).profile.findUnique({ where: { id: "master" }, select: { data: true } }).catch(() => null);
  const contact = row ? (JSON.parse(row.data) as MasterProfile).contact : null;
  return [
    { id: DEFAULT_PROFILE_ID, name: contact?.name || "My profile", headline: contact?.headline || undefined },
    ...otherProfiles().map((p) => ({ id: p.id, name: p.name, headline: p.headline })),
  ];
}

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sprung Back",
  description: "Find your next job after a layoff: jobs that fit, resumes tailored for you, and every application tracked.",
  openGraph: { title: "Sprung Back", siteName: "Sprung Back", description: "Find your next job after a layoff: jobs that fit, resumes tailored for you, and every application tracked." },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const followUps = await loadFollowUpFlags().then((f) => f.length).catch(() => 0);
  const activeProfile = await currentProfileId();
  const account = accountsOn() ? { email: (await currentAccount())?.email ?? null } : null;
  const profiles = await profileList(activeProfile);
  const celebrations = await getSettings().then((s) => s.celebrations).catch(() => true);
  const spend = llmConfigured() ? await spendSummary().then((x) => usd(x.month)).catch(() => null) : null;
  const bounce = previewOn();
  return (
    <html lang="en">
      <body className="min-h-screen">
        <TooltipProvider delayDuration={200}>
          <div className="flex min-h-screen flex-col md:flex-row">
            <AppSidebar llm={llmConfigured()} spend={spend} followUps={followUps} profiles={profiles} activeProfile={activeProfile} hosted={hostedMode()} account={account} coaches={previewOn()} />
            <main className="min-w-0 flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-12 lg:py-10">
              {process.env.JOBHUNTER_PRACTICE === "1" && (
                <div className="mx-auto mb-6 w-full max-w-7xl rounded-xl bg-accent px-4 py-2.5 text-sm text-accent-foreground" data-testid="practice-banner">
                  Practice copy. Changes here stay in this copy and don&apos;t affect your real app. Email checks and Add to Calendar are real.
                </div>
              )}
              <div className={bounce ? "mx-auto w-full max-w-7xl pb-20" : "mx-auto w-full max-w-7xl"}>{children}</div>
            </main>
          </div>
          {bounce && <Bounce key={activeProfile} />}
          <Celebrations enabled={celebrations} />
        </TooltipProvider>
      </body>
    </html>
  );
}
