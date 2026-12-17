/* Password gate for the shared practice copy. Only active when JOBHUNTER_PASSWORD is set
   (the practice copy sets it; your own app on this Mac does not). */
import { NextResponse, type NextRequest } from "next/server";

export const config = { runtime: "nodejs", matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };

export function middleware(req: NextRequest) {
  const password = process.env.JOBHUNTER_PASSWORD;
  if (!password) return NextResponse.next();
  const header = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
  }
  return new NextResponse("JobHunter practice copy: password required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="JobHunter practice copy", charset="UTF-8"' },
  });
}
