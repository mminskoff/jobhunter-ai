import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { claimLoginTry } from "@/lib/hosted-limits";
import { SESSION_COOKIE, endAllSessions } from "@/lib/accounts/sessions";
import { deleteLogin } from "@/lib/accounts/supabase";
import { PROFILE_COOKIE, currentAccount, currentProfileId, hostedMode, sessionsFile } from "@/lib/profiles/registry";
import { eraseProfile, zipMyData } from "@/lib/profiles/my-data";

const notHere = () => NextResponse.json({ error: "Not available here." }, { status: 404 });

/** Everything saved for the person asking, as one zip file. */
export const GET = handle(async () => {
  if (!hostedMode()) return notHere();
  const [id, account] = await Promise.all([currentProfileId(), currentAccount()]);
  const zip = await zipMyData(id, account?.email ?? null);
  return new Response(new Uint8Array(zip), { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="sprung-back-my-data.zip"', "Cache-Control": "no-store" } });
});

/** Deletes the profile and its login for good. With a login, the password is asked for again. */
export const DELETE = handle(async (req: Request) => {
  if (!hostedMode()) return notHere();
  const b = (await req.json().catch(() => ({}))) as { confirm?: unknown; password?: unknown };
  if (b.confirm !== true) throw new Error("Confirm that you want to delete everything.");
  const [id, account] = await Promise.all([currentProfileId(), currentAccount()]);
  if (account) {
    if (typeof b.password !== "string" || !b.password) throw new Error("Enter your password.");
    claimLoginTry("delete", account.email);
    // The login goes first: a wrong password, or logins being down, leaves everything as it was.
    await deleteLogin(account.email, b.password);
    endAllSessions(sessionsFile(), account.userId);
  }
  await eraseProfile(id);
  const res = NextResponse.json({ deleted: true });
  res.cookies.delete(PROFILE_COOKIE);
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
