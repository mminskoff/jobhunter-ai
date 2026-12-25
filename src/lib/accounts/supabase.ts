/* Email and password accounts, for the hosted copy only. Supabase keeps the passwords and sends the emails;
   everyone's jobs and resumes stay in their own profile here. Off unless both settings are present, so a copy
   without them (your Mac, or the live app before it's switched on) works exactly as before. */
import { hostedMode } from "../profiles/registry";

const base = () => (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
/** The publishable key: it only identifies the project and is safe to be public. Never put a secret key here. */
const key = () => (process.env.SUPABASE_PUBLISHABLE_KEY ?? "").trim();

export const accountsOn = () => hostedMode() && Boolean(base() && key());

export interface AuthUser { id: string; email: string }

export class AccountError extends Error {
  constructor(message: string, readonly code = "") { super(message); }
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check both, or reset your password.",
  email_not_confirmed: "Confirm your email first. Open the link we sent you, then log in.",
  weak_password: "That password is too easy to guess. Try a longer one, like three or four random words.",
  same_password: "That's already your password. Choose a new one, or go back and log in.",
  email_address_invalid: "We can't send to that email address. Check it for typos.",
  email_address_not_authorized: "We can't send email to that address yet. Please try again later.",
  over_email_send_rate_limit: "We've sent a lot of emails in a short time. Wait an hour, then try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes, then try again.",
  signup_disabled: "New logins are paused right now. Please try again later.",
  user_banned: "This login has been turned off.",
};
const TRY_LATER = "Logins aren't working right now. Your profile is safe. Please try again in a few minutes.";
const LINK_EXPIRED = "This link has expired or was already used. Ask for a new one.";

async function call<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base()}/${path.startsWith("rest/") ? path : `auth/v1/${path}`}`, {
      method: init.method ?? "POST",
      headers: { apikey: key(), "Content-Type": "application/json", ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new AccountError(TRY_LATER, "unreachable");
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return data as T;
  const code = String(data.error_code ?? data.error ?? "");
  if (init.token && (res.status === 401 || res.status === 403)) throw new AccountError(LINK_EXPIRED, "link_expired");
  // Never log the address or the password, only what kind of problem it was.
  if (!MESSAGES[code]) console.error("[account]", res.status, code || "unknown");
  throw new AccountError(MESSAGES[code] ?? (res.status === 429 ? MESSAGES.over_request_rate_limit : TRY_LATER), code);
}

interface Session { access_token: string; user: AuthUser }
const pick = (u: AuthUser): AuthUser => ({ id: u.id, email: u.email });
const back = (url: string) => `redirect_to=${encodeURIComponent(url)}`;

/** Creates the login. `confirmed` is false while the email still has to be confirmed. `taken` means the email already
    has a login: Supabase sends nothing and makes up an id, so don't save it. Don't tell the visitor either. */
export async function signUp(email: string, password: string, returnTo: string): Promise<{ user: AuthUser; confirmed: boolean; taken: boolean }> {
  const r = await call<Partial<Session> & Partial<AuthUser> & { identities?: unknown[] }>(`signup?${back(returnTo)}`, { body: { email, password } });
  if (r.access_token && r.user) { await endSession(r.access_token); return { user: pick(r.user), confirmed: true, taken: false }; }
  if (!r.id) throw new AccountError(TRY_LATER);
  return { user: { id: r.id, email }, confirmed: false, taken: r.identities?.length === 0 };
}

/** Checks the email and password. The app keeps its own session, so Supabase's is ended straight away. */
export async function checkPassword(email: string, password: string): Promise<AuthUser> {
  const r = await call<Session>("token?grant_type=password", { body: { email, password } });
  await endSession(r.access_token);
  return pick(r.user);
}

/** Deletes the login itself, after checking its password. The database function it calls only ever deletes the caller. */
export async function deleteLogin(email: string, password: string): Promise<void> {
  let token: string;
  try {
    token = (await call<Session>("token?grant_type=password", { body: { email, password } })).access_token;
  } catch (e) {
    if ((e as AccountError).code === "invalid_credentials") throw new AccountError("That password isn't right. Nothing was deleted.", "invalid_credentials");
    throw e;
  }
  try {
    await call("rest/v1/rpc/delete_my_login", { token, body: {} });
  } catch {
    await endSession(token);
    throw new AccountError("We couldn't delete your login, so nothing was deleted. Please try again in a few minutes.", "delete_failed");
  }
}

async function endSession(token: string) {
  await call("logout?scope=local", { token }).catch(() => undefined);
}

export async function sendReset(email: string, returnTo: string) {
  await call(`recover?${back(returnTo)}`, { body: { email } });
}

export async function resendConfirmation(email: string, returnTo: string) {
  await call(`resend?${back(returnTo)}`, { body: { type: "signup", email } });
}

/** `token` comes from the link in the reset email. */
export async function setPassword(token: string, password: string): Promise<AuthUser> {
  const user = await call<AuthUser>("user", { method: "PUT", token, body: { password } });
  await call("logout?scope=global", { token }).catch(() => undefined);
  return pick(user);
}
