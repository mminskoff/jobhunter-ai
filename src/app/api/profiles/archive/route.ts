import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { PROFILE_COOKIE, archiveProfile, currentProfileId, hostedMode } from "@/lib/profiles/registry";

/** POST { id }: remove a profile from the list. Its folder moves to storage/archive; nothing is deleted. */
export const POST = handle(async (req: Request) => {
  const { id } = (await req.json()) as { id?: string };
  if (!id) throw new Error("Which profile?");
  // Hosted testers can only remove their own profile.
  if (hostedMode() && id !== (await currentProfileId())) throw new Error("You can only remove your own profile.");
  archiveProfile(id);
  const res = NextResponse.json({ archived: id });
  if (hostedMode()) res.cookies.delete(PROFILE_COOKIE);
  return res;
});
