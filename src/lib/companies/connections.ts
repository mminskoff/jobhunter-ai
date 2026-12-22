/* People you know: added by hand from a job, or from the Connections.csv in LinkedIn's own data export (Settings →
   Data privacy → Get a copy of your data). Nothing logs into or scrapes LinkedIn, and nothing here sends messages. */
import Papa from "papaparse";
import crypto from "node:crypto";
import { prisma } from "../db";
import { linkedInProfileUrl, linkedInUrlProblem } from "../forms";

/** People added by hand have ids that start with this, so importing or removing a LinkedIn file never touches them. */
export const ADDED = "added_";
export const importedOnly = { NOT: { id: { startsWith: ADDED } } };

export interface ConnectionRow {
  firstName: string;
  lastName: string;
  url: string | null;
  email: string | null;
  company: string;
  position: string | null;
  connectedOn: string | null;
}

const SUFFIX = /\b(inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|technologies|technology|labs|hq|group|holdings)\b/g;

/** Normalized company name for matching: "Stripe, Inc." and "stripe" match; "Google" and "Google DeepMind" don't. */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\.(com|io|ai|co)\b/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(SUFFIX, " ")
    .replace(/^\s*the\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** LinkedIn's file starts with a few "Notes" lines before the real header row. */
export function parseConnectionsCsv(text: string): { rows: ConnectionRow[]; skipped: number; error?: string } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const start = lines.findIndex((l) => /^"?first name"?\s*,\s*"?last name"?/i.test(l.trim()));
  if (start < 0) return { rows: [], skipped: 0, error: "This doesn't look like LinkedIn's Connections.csv (no “First Name, Last Name, …” header)." };
  const parsed = Papa.parse<Record<string, string>>(lines.slice(start).join("\n"), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
  if (!parsed.meta.fields?.includes("company"))
    return { rows: [], skipped: 0, error: "This file doesn't list where people work, so it can't be matched to jobs. LinkedIn is reported to have removed companies from new files on December 20, 2026. You can add people from any job instead, under “Who you know here”." };
  const rows: ConnectionRow[] = [];
  let skipped = 0;
  const get = (r: Record<string, string>, k: string) => (r[k] ?? "").trim() || null;
  for (const r of parsed.data) {
    const company = get(r, "company");
    const firstName = get(r, "first name");
    if (!company || !firstName) { skipped++; continue; }
    rows.push({ firstName, lastName: get(r, "last name") ?? "", url: get(r, "url"), email: get(r, "email address"), company, position: get(r, "position"), connectedOn: get(r, "connected on") });
  }
  return { rows, skipped };
}

/** Replaces the connections from your last export. People you added by hand stay, and aren't added twice. */
export async function importConnections(text: string) {
  const { rows, skipped, error } = parseConnectionsCsv(text);
  if (error) throw new Error(error);
  if (!rows.length) throw new Error("No connections with a company were found in this file.");
  const added = await prisma.connection.findMany({ where: { id: { startsWith: ADDED }, url: { not: null } }, select: { url: true } });
  const have = new Set(added.map((a) => a.url));
  const fresh = rows.filter((r) => !r.url || !have.has(linkedInProfileUrl(r.url)));
  await prisma.$transaction([
    prisma.connection.deleteMany({ where: importedOnly }),
    prisma.connection.createMany({ data: fresh.map((r) => ({ ...r, companyKey: companyKey(r.company) })) }),
  ]);
  const companies = new Set(rows.map((r) => companyKey(r.company))).size;
  return { imported: rows.length, skipped, companies };
}

/** Saves one person you know at a company. */
export async function addConnection(input: { name?: string; url?: string; position?: string; company?: string }) {
  const name = (input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const company = (input.company ?? "").trim().slice(0, 200);
  if (!name) throw new Error("Enter their name.");
  if (!companyKey(company)) throw new Error("This job has no company name, so there is nothing to save them under.");
  const problem = linkedInUrlProblem(input.url ?? "");
  if (problem) throw new Error(problem);
  const url = linkedInProfileUrl(input.url ?? "");
  const [firstName, ...rest] = name.split(" ");
  const lastName = rest.join(" ");
  const key = companyKey(company);
  const same = (await prisma.connection.findMany({ where: { companyKey: key } })).find((c) =>
    url && c.url ? linkedInProfileUrl(c.url) === url : `${c.firstName} ${c.lastName}`.trim().toLowerCase() === name.toLowerCase());
  if (same) throw new Error(`${`${same.firstName} ${same.lastName}`.trim()} is already saved at ${company}.`);
  return prisma.connection.create({ data: { id: ADDED + crypto.randomUUID(), firstName, lastName, url, company, companyKey: key, position: (input.position ?? "").trim().slice(0, 200) || null } });
}

/** Removes one person you added by hand. */
export async function removeConnection(id: string) {
  if (!id.startsWith(ADDED)) throw new Error("This person came from your LinkedIn file. Remove the file in Settings.");
  return prisma.connection.deleteMany({ where: { id } });
}

export type RoleGroup = "hiring" | "design" | "recruiting" | "other";
export const ROLE_GROUP_LABEL: Record<RoleGroup, string> = { hiring: "Design leadership", design: "Design team", recruiting: "Recruiting", other: "Other" };
const ROLE_ORDER: RoleGroup[] = ["hiring", "design", "recruiting", "other"];

/** How close someone likely is to a design hire, from their LinkedIn position text only. */
export function roleGroup(position: string | null | undefined): RoleGroup {
  const p = (position ?? "").toLowerCase();
  if (!p) return "other";
  if (/recruit|talent|sourcer|sourcing|people partner/.test(p)) return "recruiting";
  const design = /\b(design|designer|ux|ui|user experience|user research|creative|product design)\b/.test(p);
  if (design && /\b(head|director|vp|vice president|manager|chief|cdo)\b/.test(p)) return "hiring";
  if (design) return "design";
  return "other";
}

export type Contact = { id: string; firstName: string; lastName: string; url: string | null; position: string | null; company: string; connectedOn: string | null; group: RoleGroup };

/** Your connections at each of these companies (keyed by the job's company name). */
export async function contactsByCompany(companyNames: string[]): Promise<Map<string, Contact[]>> {
  const keys = new Map<string, string[]>();
  for (const n of new Set(companyNames)) {
    const k = companyKey(n);
    if (k) keys.set(k, [...(keys.get(k) ?? []), n]);
  }
  const rows = keys.size ? await prisma.connection.findMany({ where: { companyKey: { in: [...keys.keys()] } }, orderBy: [{ lastName: "asc" }] }) : [];
  const out = new Map<string, Contact[]>();
  for (const r of rows) for (const n of keys.get(r.companyKey) ?? []) out.set(n, [...(out.get(n) ?? []), { ...r, group: roleGroup(r.position) }]);
  for (const list of out.values()) list.sort((a, b) => ROLE_ORDER.indexOf(a.group) - ROLE_ORDER.indexOf(b.group));
  return out;
}

/** Job company names where you know someone. */
export async function companiesWithContacts(): Promise<string[]> {
  const [names, conns] = await Promise.all([
    prisma.job.findMany({ distinct: ["companyName"], select: { companyName: true } }),
    prisma.connection.findMany({ distinct: ["companyKey"], select: { companyKey: true } }),
  ]);
  const have = new Set(conns.map((c) => c.companyKey));
  return names.map((n) => n.companyName).filter((n) => have.has(companyKey(n)));
}

/** A short, honest referral ask. You edit and send it yourself on LinkedIn. */
export function referralMessage(contact: { firstName: string }, job: { title: string; companyName: string; url?: string | null }, pitch: string): string {
  return [
    `Hi ${contact.firstName}, hope you're doing well!`,
    ``,
    `I'm applying for the ${job.title} role at ${job.companyName}${job.url ? ` (${job.url})` : ""}. ${pitch}`,
    ``,
    `Would you be open to referring me, or pointing me to the right person on the team? I'm happy to send my resume and a short blurb to make it easy. Thanks either way!`,
  ].join("\n");
}

/** One line on why you fit. The Amazon lines are paraphrased from the owner's verified resume facts (summary, AB-1,
    AB-2), so everyone else gets a line that claims nothing about them. Editable before sending. */
export function referralPitch(roleFamily: string | null, owner: boolean): string {
  if (!owner) return "I think it's a strong fit for my background.";
  if (roleFamily === "design-systems") return "It lines up closely with my work at Amazon, where I led Ink, the Amazon Business design system used by 72 teams.";
  if (roleFamily === "ai-product-design") return "It lines up closely with my work at Amazon, where I created a behavior system for AI agents used in every Amazon Business Assistant response.";
  return "I've spent nearly a decade at Amazon designing end-to-end product experiences and the design systems behind them, most recently for AI agents.";
}
