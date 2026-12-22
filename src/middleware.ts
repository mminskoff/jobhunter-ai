/* Gates for shared copies. Your own app on this Mac sets none of these, so nothing here runs for it.
   - JOBHUNTER_PASSWORD: a shared password (practice copy and hosted tester copy).
   - JOBHUNTER_HOSTED=1: each browser must have its own profile; new visitors go to the welcome wizard. */
import { NextResponse, type NextRequest } from "next/server";
import { profileForCookies } from "@/lib/profiles/registry";

export const config = { runtime: "nodejs", matcher: "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)" };

/** Pages and APIs a visitor without a profile may use: the wizard, what it calls, and logging in. */
const OPEN_TO_NEW = [/^\/welcome$/, /^\/api\/onboarding\//, /^\/api\/profiles$/, /^\/api\/health$/, /^\/api\/places$/, /^\/api\/logos\//, /^\/(login|forgot-password|reset-password)$/, /^\/api\/account\//];
/** Never available on the hosted copy (your Mac's email, calendar, and the Chrome Fill helper). */
const HOSTED_BLOCKED = [/^\/api\/mail\//, /^\/api\/fill\//, /^\/api\/profiles\/switch$/];

/** Forgiving form of a typed or pasted password. Only letters and digits count, so capital letters, spaces,
    line breaks, hidden characters and dashes that turn into "–" don't matter, nor a pasted "JOBHUNTER_PASSWORD=" prefix.
    o/0 and l/1/i look alike, so they count as the same. */
export function loosePassword(s: string): string {
  return s
    .toLowerCase()
    .replace(/^.*jobhunter_password=/, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/o/g, "0")
    .replace(/[li]/g, "1");
}

function passwordOk(req: NextRequest, password: string): boolean {
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  if (scheme !== "Basic" || !encoded) return false;
  const decoded = Buffer.from(encoded, "base64").toString("utf8");
  return loosePassword(decoded.slice(decoded.indexOf(":") + 1)) === loosePassword(password);
}

export function middleware(req: NextRequest) {
  const password = process.env.JOBHUNTER_PASSWORD;
  const hosted = process.env.JOBHUNTER_HOSTED === "1";
  const realm = hosted ? "Sprung Back tester copy" : "Sprung Back practice copy";
  // Railway's health check can't send the password; the health route shows no personal data.
  if (hosted && req.nextUrl.pathname === "/api/health") return NextResponse.next();
  if (password && !passwordOk(req, password)) {
    return new NextResponse(`${realm}: password required.`, { status: 401, headers: { "WWW-Authenticate": `Basic realm="${realm}", charset="UTF-8"` } });
  }
  if (!hosted) return NextResponse.next();

  const path = req.nextUrl.pathname;
  if (HOSTED_BLOCKED.some((r) => r.test(path))) return NextResponse.json({ error: "Not available in the beta." }, { status: 404 });
  const hasProfile = profileForCookies((name) => req.cookies.get(name)?.value) !== null;
  if (hasProfile || OPEN_TO_NEW.some((r) => r.test(path))) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Set up your profile first." }, { status: 401 });
  // Relative redirect: behind Tailscale/Railway the server's own URL is localhost, not the public link.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  return NextResponse.redirect(new URL("/welcome", `${proto}://${host}`));
}
