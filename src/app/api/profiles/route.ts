import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { claimSignup } from "@/lib/hosted-limits";
import { createProfile, type OnboardingInput } from "@/lib/profiles/create";
import { cleanSearch } from "@/lib/profiles/search";
import { PROFILE_COOKIE, claimProfile, currentAccount, hostedMode, profileContext, updateProfileEntry } from "@/lib/profiles/registry";
import { startBulkRefresh } from "@/lib/scout/bulk";

/** POST the finished onboarding wizard: creates the profile, opens it, and starts the first job search. */
export const POST = handle(async (req: Request) => {
  const b = (await req.json()) as OnboardingInput;
  const input: OnboardingInput = {
    ...cleanSearch(b),
    token: typeof b.token === "string" ? b.token : undefined,
    name: String(b.name ?? "").trim().slice(0, 80),
    email: String(b.email ?? "").trim().slice(0, 120),
    phone: String(b.phone ?? "").trim().slice(0, 40),
  };
  if (!input.name) throw new Error("A name is required.");
  if (!input.roles.length) throw new Error("Pick at least one role.");
  const account = await currentAccount();
  if (account && claimProfile(account.userId)) throw new Error("Your login already has a profile. Log out first to set up another one.");
  claimSignup();
  const { id } = await createProfile(input);
  if (account) updateProfileEntry(id, { userId: account.userId });
  await profileContext.run(id, () => startBulkRefresh({ trigger: "manual" }));
  const res = NextResponse.json({ id });
  // Hosted: this browser's key to its profile. Long-lived, not readable by page scripts.
  if (hostedMode() && !account) res.cookies.set(PROFILE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
});
