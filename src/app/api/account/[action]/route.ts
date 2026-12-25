import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { handle } from "@/lib/api";
import { emailProblem, passwordProblem } from "@/lib/forms";
import { claimLoginTry } from "@/lib/hosted-limits";
import { SESSION_COOKIE, SESSION_DAYS, endAllSessions, endSession, startSession } from "@/lib/accounts/sessions";
import { accountsOn, checkPassword, resendConfirmation, sendReset, setPassword, signUp, type AuthUser } from "@/lib/accounts/supabase";
import { DEFAULT_PROFILE_ID, PROFILE_COOKIE, claimProfile, currentAccount, currentProfileId, sessionsFile, updateProfileEntry } from "@/lib/profiles/registry";

/** Behind Railway the server's own address is localhost, so use the public one. Supabase only accepts addresses on its list. */
function origin(req: Request): string {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${req.headers.get("x-forwarded-proto")?.split(",")[0] ?? url.protocol.replace(":", "")}://${host}`;
}

async function logIn(req: Request, user: AuthUser) {
  // The login may be older than this profile, so it can take the one open in this browser.
  const profile = claimProfile(user.id, (await cookies()).get(PROFILE_COOKIE)?.value);
  const res = NextResponse.json({ next: profile ? "/" : "/welcome" });
  res.cookies.set(SESSION_COOKIE, startSession(sessionsFile(), user), { httpOnly: true, sameSite: "lax", secure: origin(req).startsWith("https:"), path: "/", maxAge: SESSION_DAYS * 86_400 });
  return res;
}

export const POST = handle(async (req: Request, ctx: { params: Promise<{ action: string }> }) => {
  if (!accountsOn()) return NextResponse.json({ error: "Logins aren't available here." }, { status: 404 });
  const { action } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 254);
  const password = typeof b.password === "string" ? b.password : "";
  const needEmail = () => {
    const problem = email ? emailProblem(email) : "Enter your email.";
    if (problem) throw new Error(problem);
    claimLoginTry(action, email);
  };
  const needPassword = () => {
    const problem = passwordProblem(password);
    if (problem) throw new Error(problem);
  };

  switch (action) {
    case "signup": {
      const profile = await currentProfileId();
      if (await currentAccount()) throw new Error("You're already logged in.");
      if (profile === DEFAULT_PROFILE_ID) throw new Error("Set up your profile first, then add a login.");
      needPassword(); needEmail();
      const { user, confirmed, taken } = await signUp(email, password, `${origin(req)}/login?confirmed=1`);
      updateProfileEntry(profile, { pendingUserId: taken ? undefined : user.id });
      return confirmed ? logIn(req, user) : NextResponse.json({ sent: true });
    }
    case "login":
      needEmail();
      if (!password) throw new Error("Enter your password.");
      return logIn(req, await checkPassword(email, password));
    case "logout": {
      endSession(sessionsFile(), (await cookies()).get(SESSION_COOKIE)?.value);
      const res = NextResponse.json({ ok: true });
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    case "forgot":
      needEmail();
      await sendReset(email, `${origin(req)}/reset-password`);
      return NextResponse.json({ sent: true });
    case "resend":
      needEmail();
      await resendConfirmation(email, `${origin(req)}/login?confirmed=1`);
      return NextResponse.json({ sent: true });
    case "reset": {
      needPassword();
      const user = await setPassword(String(b.token ?? ""), password);
      endAllSessions(sessionsFile(), user.id);
      return logIn(req, user);
    }
    default:
      return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
});
