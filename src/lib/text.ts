import { parse, HTMLElement, Node, NodeType } from "node-html-parser";
import type { RemoteType } from "./types";

const ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ",
  "&rsquo;": "’", "&lsquo;": "‘", "&ldquo;": "“", "&rdquo;": "”", "&ndash;": "–", "&mdash;": "—", "&hellip;": "…", "&bull;": "•",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}

/** Greenhouse returns HTML-escaped HTML; unescape if needed. */
export function maybeUnescapeHtml(s: string): string {
  return /&lt;\/?[a-z]/i.test(s) ? decodeEntities(s) : s;
}

const BLOCK = new Set(["p", "div", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "br", "section", "tr"]);

export function htmlToText(html: string): string {
  if (!html) return "";
  const root = parse(maybeUnescapeHtml(html));
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === NodeType.TEXT_NODE) {
      out.push(decodeEntities(n.rawText));
      return;
    }
    const el = n as HTMLElement;
    const tag = el.tagName?.toLowerCase();
    if (tag === "script" || tag === "style") return;
    if (tag === "li") out.push("\n• ");
    else if (tag && BLOCK.has(tag)) out.push("\n");
    el.childNodes.forEach(walk);
    if (tag && BLOCK.has(tag)) out.push("\n");
  };
  walk(root);
  return out
    .join("")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type SectionKey = "responsibilities" | "requirements" | "preferred";
const HEADINGS: [SectionKey, RegExp][] = [
  ["preferred", /(preferred|nice[- ]to[- ]have|bonus|pluses|plus if|extra credit|ideally|it'?s a plus|stand out)/i],
  ["requirements", /(requirement|qualification|what you('|’)ll (need|bring)|you (have|bring|might be|are)|about you|who you are|what we('|’)re looking for|skills|experience|must have|you should|we('|’)d love|ideal candidate)/i],
  ["responsibilities", /(responsibilit|what you('|’)ll do|what you will do|the role|in this role|you will|day[- ]to[- ]day|your impact|what you('|’)ll work on|you('|’)ll)/i],
];

/** Split a description into responsibilities / requirements / preferred lists using headings + bullets. */
export function extractSections(text: string): Record<SectionKey, string[]> {
  const res: Record<SectionKey, string[]> = { responsibilities: [], requirements: [], preferred: [] };
  let current: SectionKey | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = /^[•\-*·]\s*/.test(line);
    const clean = line.replace(/^[•\-*·]\s*/, "").trim();
    if (!isBullet && clean.length < 90) {
      const h = HEADINGS.find(([, re]) => re.test(clean));
      if (h) {
        current = h[0];
        continue;
      }
      if (/:$/.test(clean) || clean.length < 40) {
        // other heading — stop collecting
        if (!/[.!?]$/.test(clean)) current = null;
      }
    }
    if (isBullet && current && clean.length > 3) res[current].push(clean);
  }
  return res;
}

export interface Salary {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: "year" | "hour" | "month" | null;
}

function toNum(s: string, k?: string): number {
  const n = parseFloat(s.replace(/,/g, ""));
  return k && /k/i.test(k) ? n * 1000 : n;
}

/** Parse a salary range from free text, e.g. "$180,000 - $250,000 USD" or "$180K–$250K". */
export function parseSalary(text: string): Salary {
  const none: Salary = { min: null, max: null, currency: null, period: null };
  if (!text) return none;
  const re = /(US\$|\$|USD\s?|£|€|CA\$|C\$)\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?)\s?([kK])?\s*(?:-|–|—|to)\s*(?:US\$|\$|USD\s?|£|€|CA\$|C\$)?\s?(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?)\s?([kK])?/;
  const m = text.match(re);
  if (!m) return none;
  let min = toNum(m[2], m[3]);
  let max = toNum(m[4], m[5] ?? m[3]);
  if (min > max) [min, max] = [max, min];
  if (max < 1000 && !m[3] && !m[5]) {
    // hourly
    if (max < 20) return none;
    const cur = m[1].includes("£") ? "GBP" : m[1].includes("€") ? "EUR" : m[1].includes("C") ? "CAD" : "USD";
    return { min, max, currency: cur, period: "hour" };
  }
  if (max < 30000) return none;
  const cur = m[1].includes("£") ? "GBP" : m[1].includes("€") ? "EUR" : /CA|C\$/.test(m[1]) ? "CAD" : "USD";
  return { min: Math.round(min), max: Math.round(max), currency: cur, period: "year" };
}

export function detectRemote(location: string | null | undefined, text = "", workplaceHint?: string | null): RemoteType {
  const hint = (workplaceHint || "").toLowerCase();
  if (hint.includes("hybrid")) return "hybrid";
  if (hint.includes("remote")) return "remote";
  if (hint.includes("onsite") || hint.includes("on-site") || hint.includes("in office")) return "onsite";
  const loc = (location || "").toLowerCase();
  if (/hybrid/.test(loc)) return "hybrid";
  if (/remote|anywhere|distributed/.test(loc)) return "remote";
  const t = text.toLowerCase();
  if (/\bhybrid\b/.test(t)) return "hybrid";
  if (/\b(fully remote|remote[- ]first|100% remote|work from anywhere|remote role|this role is remote|remote \(us\)|remote in the us)\b/.test(t))
    return "remote";
  if (/\b(in[- ]office|on[- ]?site)\b/.test(t)) return "onsite";
  return loc ? "unknown" : "unknown";
}

export function canonicalizeUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u.trim());
    url.hash = "";
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_|gh_src|source|ref|lever-|src)/i.test(k)) url.searchParams.delete(k);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    let s = url.toString();
    if (s.endsWith("/")) s = s.slice(0, -1);
    return s;
  } catch {
    return null;
  }
}

export function slugify(s: string): string {
  return s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function normalizeForCompare(s: string): string {
  return s
    .replace(/\*\*/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function stripBold(s: string): string {
  return s.replace(/\*\*/g, "");
}

/** YYYY-MM-DD in the machine's local time zone (toISOString() would give the UTC date). */
export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Parse a YYYY-MM-DD from a date input as local noon, so it never shifts a day across time zones. */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** "just now", "12 min ago", "3 hours ago", "yesterday", "4 days ago". */
export function timeAgo(then: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - then) / 60000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
