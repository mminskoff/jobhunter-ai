import { INDUSTRIES, OTHER_INDUSTRY } from "@/lib/profiles/industries";
import { adzunaConfigured } from "@/lib/scout/adzuna";
import { llmConfigured } from "@/lib/settings";
import { Wizard } from "./wizard";
import { hostedMode } from "@/lib/profiles/registry";

export const metadata = { title: "Welcome · JobHunter AI" };

export default function WelcomePage() {
  return <Wizard industries={[...INDUSTRIES, OTHER_INDUSTRY]} ai={llmConfigured()} adzuna={adzunaConfigured()} hosted={hostedMode()} />;
}
