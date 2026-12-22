/* Company logos: fetched once from the company's own website (its touch icon or favicon) and cached in
   storage/logos. No third-party logo service sees which companies you look at. Misses are cached too. */
import { publicFetch } from "../public-fetch";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../db";

const DIR = path.join(process.cwd(), "storage", "logos");
const MISS_TTL_MS = 7 * 24 * 3600_000;
const MAX_BYTES = 400_000;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) JobHunter/1.0 (personal job tracker)";

export interface Logo { bytes: Buffer; type: string }

const key = (name: string) => createHash("sha1").update(name.trim().toLowerCase()).digest("hex").slice(0, 16);

/** Icon links in a page's head, best first: apple-touch-icon, then the largest declared icon, then any icon. */
export function iconCandidates(html: string, base: string): string[] {
  const out: { url: string; rank: number }[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "";
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href || !/(^|\s)(apple-touch-icon(-precomposed)?|icon|shortcut icon)(\s|$)/.test(rel)) continue;
    if (/mask-icon/.test(rel)) continue;
    const size = Number(tag.match(/\bsizes=["'](\d+)x\d+["']/i)?.[1] ?? 0);
    const rank = (rel.includes("apple-touch-icon") ? 1000 : 0) + (size || (href.endsWith(".svg") ? 512 : 16));
    try { out.push({ url: new URL(href.replace(/&amp;/g, "&"), base).toString(), rank }); } catch { /* bad href */ }
  }
  return out.sort((a, b) => b.rank - a.rank).map((x) => x.url);
}

async function fetchImage(url: string): Promise<Logo | null> {
  try {
    const r = await publicFetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000), redirect: "follow" });
    if (!r.ok) return null;
    const type = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const bytes = Buffer.from(await r.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES) return null;
    if (type.startsWith("image/")) return { bytes, type };
    if (url.endsWith(".ico") && type === "application/octet-stream") return { bytes, type: "image/x-icon" };
    return null;
  } catch {
    return null;
  }
}

async function findLogo(website: string): Promise<Logo | null> {
  const root = new URL(/^https?:\/\//.test(website) ? website : `https://${website}`);
  const base = `${root.protocol}//${root.host}/`;
  let html = "";
  try {
    const r = await publicFetch(base, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000), redirect: "follow" });
    if (r.ok) html = (await r.text()).slice(0, 300_000);
  } catch { /* fall through to well-known paths */ }
  const tried = new Set<string>();
  for (const url of [...iconCandidates(html, base), base + "apple-touch-icon.png", base + "favicon.ico"]) {
    if (tried.has(url)) continue;
    tried.add(url);
    const logo = await fetchImage(url);
    if (logo) return logo;
  }
  return null;
}

/** The cached logo for a company by name, fetching it the first time. Null when the company or its icon isn't found. */
export async function companyLogo(name: string): Promise<Logo | null> {
  const k = key(name);
  await mkdir(DIR, { recursive: true });
  const meta = path.join(DIR, `${k}.json`);
  try {
    const m = JSON.parse(await readFile(meta, "utf8")) as { type: string | null };
    if (m.type) return { bytes: await readFile(path.join(DIR, `${k}.img`)), type: m.type };
    if (Date.now() - (await stat(meta)).mtimeMs < MISS_TTL_MS) return null;
  } catch { /* not cached yet */ }

  const company = await prisma.company.findFirst({ where: { name }, select: { website: true } });
  const logo = company?.website ? await findLogo(company.website) : null;
  if (logo) await writeFile(path.join(DIR, `${k}.img`), logo.bytes);
  await writeFile(meta, JSON.stringify({ name, type: logo?.type ?? null }));
  return logo;
}
