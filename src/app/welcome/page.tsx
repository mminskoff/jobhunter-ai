import { INDUSTRIES, OTHER_INDUSTRY } from "@/lib/profiles/industries";
import { adzunaConfigured } from "@/lib/scout/adzuna";
import { llmConfigured } from "@/lib/settings";
import { accountsOn } from "@/lib/accounts/supabase";
import { Wizard } from "./wizard";
import { DEFAULT_PROFILE_ID, currentAccount, currentProfileId, hostedMode } from "@/lib/profiles/registry";

export const metadata = { title: "Welcome · Sprung Back" };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  // A tester who already has a profile can go back to it instead of making another.
  const hasProfile = (await currentProfileId()) !== DEFAULT_PROFILE_ID;
  const account = await currentAccount();
  return <Wizard industries={[...INDUSTRIES, OTHER_INDUSTRY]} ai={llmConfigured()} adzuna={adzunaConfigured()} hosted={hostedMode()} hasProfile={hasProfile} canLogIn={accountsOn() && !account} loggedIn={Boolean(account)} deleted={!hasProfile && (await searchParams).deleted === "1"} />;
}
