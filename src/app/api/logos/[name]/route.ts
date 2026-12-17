import { companyLogo } from "@/lib/companies/logo";

/** A company's logo, cached locally after the first fetch from the company's own site. 404 = show initials. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const logo = await companyLogo(decodeURIComponent(name)).catch(() => null);
  if (!logo) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      "Cache-Control": "public, max-age=604800",
      // Icons come from other sites: never let one run as a page here (an SVG opened directly, for example).
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
