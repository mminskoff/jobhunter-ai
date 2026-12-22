/* Manual job entry: public URL extraction (only where permitted) → editable draft. */
import { publicFetch } from "../public-fetch";
import { parse } from "node-html-parser";
import { detectRemote, extractSections, htmlToText, parseSalary } from "../text";
import type { NormalizedJob } from "../types";
import { fetchSingleAtsJob, parseAtsUrl } from "./connectors";

const UA = "JobHunterAI-local/0.1 (personal job search tool)";

export interface ExtractResult {
  ok: boolean;
  method: "ats-api" | "json-ld" | "page-text" | "none";
  job?: Partial<NormalizedJob>;
  message: string;
}

/** Minimal robots.txt check for User-agent: * groups. */
export async function robotsAllows(url: string): Promise<boolean> {
  try {
    const u = new URL(url);
    const r = await publicFetch(`${u.origin}/robots.txt`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return true;
    const lines = (await r.text()).split("\n").map((l) => l.replace(/#.*/, "").trim());
    let applies = false;
    const disallow: string[] = [];
    const allow: string[] = [];
    for (const l of lines) {
      const [k, ...rest] = l.split(":");
      const v = rest.join(":").trim();
      if (/^user-agent$/i.test(k)) applies = v === "*" || /jobhunter/i.test(v);
      else if (applies && /^disallow$/i.test(k) && v) disallow.push(v);
      else if (applies && /^allow$/i.test(k) && v) allow.push(v);
    }
    const p = u.pathname + u.search;
    const match = (rules: string[]) => Math.max(-1, ...rules.filter((d) => p.startsWith(d.replace(/\*.*$/, ""))).map((d) => d.length));
    return match(allow) >= match(disallow);
  } catch {
    return true;
  }
}

export async function extractFromUrl(url: string, companyHint?: string): Promise<ExtractResult> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, method: "none", message: "That doesn't look like a valid URL." };
  }
  if (parseAtsUrl(url)) {
    try {
      const j = await fetchSingleAtsJob(url, companyHint);
      if (j) return { ok: true, method: "ats-api", job: j, message: `Fetched via the public ${j.atsProvider} API.` };
    } catch (e) {
      return { ok: false, method: "none", message: `${(e as Error).message} Paste the description manually.` };
    }
  }
  if (!(await robotsAllows(url)))
    return { ok: false, method: "none", message: `${u.hostname} disallows automated access to this page (robots.txt). Paste the job description manually.` };
  let html: string;
  try {
    const r = await publicFetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, signal: AbortSignal.timeout(15000), redirect: "follow" });
    if (r.status === 401 || r.status === 403) return { ok: false, method: "none", message: `The site requires sign-in or blocked the request (HTTP ${r.status}). Paste the description manually.` };
    if (r.status === 429) return { ok: false, method: "none", message: "The site rate-limited the request. Try later or paste the description." };
    if (!r.ok) return { ok: false, method: "none", message: `The page returned HTTP ${r.status}. Paste the description manually.` };
    html = await r.text();
  } catch (e) {
    return { ok: false, method: "none", message: `Couldn't load the page (${(e as Error).message}). Paste the description manually.` };
  }
  if (/captcha|cf-challenge|are you a robot/i.test(html.slice(0, 20000)))
    return { ok: false, method: "none", message: "The page shows a bot check. Sprung Back won't bypass it — paste the description manually." };

  const root = parse(html);
  // 1) schema.org JobPosting (most ATS and career sites publish it)
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.text);
      const items = (Array.isArray(data) ? data : data["@graph"] ?? [data]) as Record<string, unknown>[];
      const jp = items.find((x) => x["@type"] === "JobPosting") as Record<string, any> | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!jp) continue;
      const desc = htmlToText(String(jp.description ?? ""));
      const loc = [jp.jobLocation].flat().filter(Boolean).map((l: any) => [l?.address?.addressLocality, l?.address?.addressRegion].filter(Boolean).join(", ")).filter(Boolean).join("; "); // eslint-disable-line @typescript-eslint/no-explicit-any
      const bs = jp.baseSalary?.value;
      let salary = parseSalary(desc);
      if (bs && (bs.minValue || bs.value)) {
        const unit = String(bs.unitText ?? "YEAR").toLowerCase();
        salary = { min: Number(bs.minValue ?? bs.value), max: Number(bs.maxValue ?? bs.value), currency: jp.baseSalary.currency ?? "USD", period: unit.includes("hour") ? "hour" : unit.includes("month") ? "month" : "year" };
      }
      return {
        ok: true,
        method: "json-ld",
        message: "Extracted from the page's structured JobPosting data. Review before saving.",
        job: {
          companyName: companyHint || jp.hiringOrganization?.name || u.hostname.replace(/^www\.|^careers\.|^jobs\./, ""),
          title: String(jp.title ?? ""),
          description: desc,
          ...extractSections(desc),
          location: loc || null,
          remoteType: jp.jobLocationType === "TELECOMMUTE" ? "remote" : detectRemote(loc, desc),
          salaryMin: salary.min,
          salaryMax: salary.max,
          currency: salary.currency,
          payPeriod: salary.period,
          sourceUrl: url,
          applyUrl: url,
        },
      };
    } catch {
      /* try next block */
    }
  }
  // 2) Fallback: readable page text for the user to clean up.
  const main = root.querySelector("main") ?? root.querySelector("article") ?? root.querySelector("body");
  const text = main ? htmlToText(main.innerHTML) : "";
  const title = root.querySelector("h1")?.text.trim() || root.querySelector("title")?.text.trim() || "";
  if (text.length < 300)
    return { ok: false, method: "none", message: "The page has little readable text (it may render with JavaScript). Paste the description manually.", job: { title, sourceUrl: url } };
  return {
    ok: true,
    method: "page-text",
    message: "Couldn't find structured data; pulled the page text. Please trim it to the job description before saving.",
    job: { title, description: text, ...extractSections(text), remoteType: detectRemote(null, text), sourceUrl: url, applyUrl: url, companyName: companyHint || u.hostname.replace(/^www\./, "") },
  };
}

/** Build a full NormalizedJob from user-edited manual input. */
export function manualToNormalized(input: {
  companyName: string; title: string; description: string; sourceUrl?: string; location?: string; remoteType?: string;
  salaryMin?: number | null; salaryMax?: number | null;
}): NormalizedJob {
  const desc = input.description.trim();
  const salary = input.salaryMin || input.salaryMax ? { min: input.salaryMin ?? null, max: input.salaryMax ?? null, currency: "USD", period: "year" as const } : parseSalary(desc);
  return {
    companyName: input.companyName.trim(),
    title: input.title.trim(),
    description: desc,
    descriptionHtml: null,
    ...extractSections(desc),
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
    payPeriod: salary.period,
    location: input.location?.trim() || null,
    remoteType: (["remote", "hybrid", "onsite"].includes(input.remoteType ?? "") ? input.remoteType : detectRemote(input.location, desc)) as NormalizedJob["remoteType"],
    sourceUrl: input.sourceUrl?.trim() || null,
    applyUrl: input.sourceUrl?.trim() || null,
    atsProvider: "manual",
    providerJobId: null,
  };
}
