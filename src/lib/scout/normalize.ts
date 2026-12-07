/* Pure normalization functions for Greenhouse, Lever and Ashby payloads (unit-tested with fixtures). */
import { detectRemote, extractSections, htmlToText, maybeUnescapeHtml, parseSalary } from "../text";
import type { NormalizedJob } from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any */

function sectionsFrom(text: string) {
  return extractSections(text);
}

/* ---------- Greenhouse ---------- */
export function normalizeGreenhouseJob(j: any, companyName: string, pay?: any[]): NormalizedJob {
  const html = maybeUnescapeHtml(j.content ?? "");
  const text = htmlToText(html);
  const location: string | null = j.location?.name ?? null;
  let salary = parseSalary(text);
  const range = (pay ?? j.pay_input_ranges ?? [])[0];
  if (range && range.min_cents && range.max_cents) {
    salary = {
      min: Math.round(range.min_cents / 100),
      max: Math.round(range.max_cents / 100),
      currency: range.currency_type ?? "USD",
      period: range.min_cents / 100 < 1000 ? "hour" : "year",
    };
  }
  const workplace = (j.metadata ?? []).find((m: any) => /workplace|remote|location type/i.test(m?.name ?? ""))?.value;
  return {
    companyName,
    title: String(j.title ?? "").trim(),
    description: text,
    descriptionHtml: html,
    ...sectionsFrom(text),
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
    payPeriod: salary.period,
    location,
    remoteType: detectRemote(location, text, typeof workplace === "string" ? workplace : null),
    sourceUrl: j.absolute_url ?? null,
    applyUrl: j.absolute_url ?? null,
    atsProvider: "greenhouse",
    providerJobId: String(j.id),
    rawSource: j,
  };
}

/* ---------- Lever ---------- */
export function normalizeLeverJob(j: any, companyName: string): NormalizedJob {
  const listsHtml = (j.lists ?? []).map((l: any) => `<h3>${l.text}</h3><ul>${l.content}</ul>`).join("");
  const html = `${j.description ?? ""}${listsHtml}${j.additional ?? ""}`;
  const text = htmlToText(html);
  const location: string | null = j.categories?.location ?? (j.categories?.allLocations ?? []).join("; ") ?? null;
  let salary = parseSalary(`${text} ${j.additionalPlain ?? ""}`);
  if (j.salaryRange && j.salaryRange.min && j.salaryRange.max) {
    const per = String(j.salaryRange.interval ?? "").toLowerCase();
    salary = {
      min: j.salaryRange.min,
      max: j.salaryRange.max,
      currency: j.salaryRange.currency ?? "USD",
      period: per.includes("hour") ? "hour" : per.includes("month") ? "month" : "year",
    };
  }
  return {
    companyName,
    title: String(j.text ?? "").trim(),
    description: text,
    descriptionHtml: html,
    ...sectionsFrom(text),
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
    payPeriod: salary.period,
    location,
    remoteType: detectRemote(location, text, j.workplaceType),
    sourceUrl: j.hostedUrl ?? null,
    applyUrl: j.applyUrl ?? j.hostedUrl ?? null,
    atsProvider: "lever",
    providerJobId: String(j.id),
    rawSource: j,
  };
}

/* ---------- Ashby ---------- */
export function normalizeAshbyJob(j: any, companyName: string): NormalizedJob {
  const html = j.descriptionHtml ?? "";
  const text = html ? htmlToText(html) : String(j.descriptionPlain ?? "");
  const locs = [j.location, ...(j.secondaryLocations ?? []).map((s: any) => s?.location ?? s)].filter(Boolean);
  const location = locs.join("; ") || null;
  let salary = parseSalary(j.compensation?.scrapeableCompensationSalarySummary ?? "");
  const comp = (j.compensation?.summaryComponents ?? []).find((c: any) => c.compensationType === "Salary" && c.minValue);
  if (comp) {
    const per = String(comp.interval ?? "").toLowerCase();
    salary = {
      min: comp.minValue,
      max: comp.maxValue ?? comp.minValue,
      currency: comp.currencyCode ?? "USD",
      period: per.includes("hour") ? "hour" : per.includes("month") ? "month" : "year",
    };
  }
  if (salary.min == null) salary = parseSalary(text);
  const workplace = j.workplaceType ?? (j.isRemote ? "Remote" : null);
  return {
    companyName,
    title: String(j.title ?? "").trim(),
    description: text,
    descriptionHtml: html,
    ...sectionsFrom(text),
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
    payPeriod: salary.period,
    location,
    remoteType: detectRemote(location, text, workplace),
    sourceUrl: j.jobUrl ?? null,
    applyUrl: j.applyUrl ?? j.jobUrl ?? null,
    atsProvider: "ashby",
    providerJobId: String(j.id),
    rawSource: j,
  };
}
