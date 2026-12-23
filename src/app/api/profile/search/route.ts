import { handle, ok } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/settings";
import { rescoreAll } from "@/lib/jobs/store";
import { applySearch, cleanSearch, searchProblem } from "@/lib/profiles/search";
import { currentProfileId, otherProfiles, updateProfileEntry } from "@/lib/profiles/registry";
import { searchWithNewChoices } from "@/lib/scout/bulk";

/** PUT: change what this profile is looking for, re-rank the jobs it has, and search again. */
export const PUT = handle(async (req: Request) => {
  const before = await getSettings();
  if (before.track.kind !== "general") throw new Error("This profile's search is changed in Settings.");
  const input = cleanSearch(await req.json());
  const problem = searchProblem(input);
  if (problem) throw new Error(problem);
  const after = applySearch(before, input);
  await saveSettings(after);
  // The line under their name lists their roles, unless they've written their own.
  const id = await currentProfileId();
  const line = (roles: string[]) => roles.slice(0, 2).join(" · ");
  if (otherProfiles().find((p) => p.id === id)?.headline === line(before.track.roles)) updateProfileEntry(id, { headline: line(after.track.roles) });
  const rescored = await rescoreAll();
  await searchWithNewChoices();
  return ok({ rescored });
});
