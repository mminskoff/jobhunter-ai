/* Portfolio import: reads the case studies on the candidate's own site (the website on the original resume).
   Only public pages on that one site are fetched; the text stored here is what picks are allowed to cite. */
import { publicFetch } from "../public-fetch";
import { prisma } from "../db";

const UA = "JobHunter (personal portfolio import)";

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** Visible text of an HTML page: scripts, styles and markup removed, whitespace collapsed. */
export function htmlToText(html: string): string {
  const body = html.replace(/<head[\s\S]*?<\/head>/i, " ");
  return decodeEntities(
    body
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|h[1-6]|li|section|br)>/gi, "$& ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ").trim();
}

function meta(html: string, prop: string): string {
  const m = html.match(new RegExp(`<meta[^>]*(?:property|name)="${prop}"[^>]*content="([^"]*)"`, "i"))
    ?? html.match(new RegExp(`<meta[^>]*content="([^"]*)"[^>]*(?:property|name)="${prop}"`, "i"));
  return m ? decodeEntities(m[1]).trim() : "";
}

export interface CaseLink { slug: string; path: string; cardText: string }

/** Case-study links on the home page (paths like /work/<slug>), with the card's visible text. */
export function findCaseLinks(homeHtml: string): CaseLink[] {
  const out = new Map<string, CaseLink>();
  const re = /<a\b[^>]*href="(\.?\/(?:work|case-studies|projects)\/([a-z0-9-]+))\/?"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of homeHtml.matchAll(re)) {
    if (!out.has(m[2])) out.set(m[2], { slug: m[2], path: m[1].replace(/^\./, ""), cardText: htmlToText(m[3]) });
  }
  return [...out.values()];
}

const ACRONYMS = new Set(["AI", "UX", "UI", "B2B", "B2C", "SAAS", "AR", "VR", "ML", "HR", "API"]);

/** "01 Ink Design System DESIGN SYSTEM · LEADERSHIP 2024–2026" → tags and years. */
export function parseCard(cardText: string, title: string): { tags: string; years: string } {
  const years = cardText.match(/\b(20\d\d(?:\s*[–-]\s*20\d\d)?)\b/)?.[1]?.replace(/\s/g, "") ?? "";
  let rest = cardText.replace(/^\d+\s*/, "").replace(title, "").replace(years, "").trim();
  rest = rest.replace(/\s+/g, " ");
  const word = (w: string) => (ACRONYMS.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  const tags = rest.split("·").map((t) => t.trim().split(/\s+/).map(word).join(" ")).filter(Boolean).join(" · ");
  return { tags, years };
}

export function siteRoot(website: string): string {
  const u = new URL(/^https?:\/\//.test(website) ? website : `https://${website}`);
  return `${u.protocol}//${u.host}`;
}

async function get(url: string): Promise<string> {
  const r = await publicFetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${url} returned HTTP ${r.status}.`);
  return r.text();
}

export async function portfolioWebsite(): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key: "originalResume" } });
  if (!row) return null;
  const site = (JSON.parse(row.value) as { contact?: { website?: string } }).contact?.website?.trim();
  return site || null;
}

/** Fetches the home page and each case study, then saves them. Case studies no longer on the site are hidden, not deleted. */
export async function importPortfolio(website?: string): Promise<{ imported: number; titles: string[]; site: string }> {
  const site = website ?? (await portfolioWebsite());
  if (!site) throw new Error("No portfolio website on your resume. Add one to your profile first.");
  const root = siteRoot(site);
  const links = findCaseLinks(await get(root + "/"));
  if (!links.length) throw new Error(`Found no case-study links (like /work/…) on ${root}.`);

  const titles: string[] = [];
  for (const l of links) {
    const url = root + l.path;
    const html = await get(url);
    const title = (meta(html, "og:title") || l.slug).replace(/\s+[—|-]\s+[^—|-]+$/, "").trim();
    const summary = meta(html, "og:description") || meta(html, "description");
    const body = htmlToText(html).replace(/^.*?← All work\s*/, "").slice(0, 12_000);
    const { tags, years } = parseCard(l.cardText, title);
    await prisma.caseStudy.upsert({
      where: { slug: l.slug },
      create: { slug: l.slug, title, url, tags, years, summary, body },
      update: { title, url, tags, years, summary, body, active: true, fetchedAt: new Date() },
    });
    titles.push(title);
  }
  await prisma.caseStudy.updateMany({ where: { slug: { notIn: links.map((l) => l.slug) } }, data: { active: false } });
  return { imported: titles.length, titles, site: root };
}
