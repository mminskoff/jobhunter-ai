/* Company CSV import: parse → validate → preview → dedupe → write. */
import Papa from "papaparse";
import { z } from "zod";
import { prisma } from "../db";

export const CSV_COLUMNS = [
  "name", "website", "careersUrl", "tier", "atsProvider", "atsBoardId", "verificationStatus",
  "lastAttemptedRefresh", "lastSuccessfulRefresh", "errorDetails", "notes",
] as const;

const PROVIDERS = ["greenhouse", "lever", "ashby", "workday", "eightfold", "apple", "unknown", "unsupported"] as const;

const urlish = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+/.test(v), "must be an http(s) URL");

export const CompanyRow = z.object({
  name: z.string().trim().min(1, "name is required"),
  website: urlish,
  careersUrl: urlish,
  tier: z.coerce.number().int().min(1).max(3).catch(3),
  atsProvider: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v || "unknown")
    .pipe(z.enum(PROVIDERS)),
  atsBoardId: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => !v || /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+){0,2}$/.test(v), "board ID may only contain letters, digits, . _ - (Workday and Eightfold IDs use / between parts)"),
  notes: z.string().trim().optional(),
});
export type CompanyRowT = z.infer<typeof CompanyRow>;

export interface PreviewRow {
  line: number;
  ok: boolean;
  errors: string[];
  data?: CompanyRowT;
  action: "create" | "update" | "duplicate-in-file" | "invalid";
}

export interface CsvPreview {
  rows: PreviewRow[];
  counts: { total: number; create: number; update: number; duplicate: number; invalid: number };
  missingColumns: string[];
}

export function parseCompanyCsv(text: string, existingNames: string[] = []): CsvPreview {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  const fields = parsed.meta.fields ?? [];
  const missingColumns = ["name"].filter((c) => !fields.includes(c));
  const existing = new Set(existingNames.map((n) => n.toLowerCase()));
  const seen = new Set<string>();
  const rows: PreviewRow[] = parsed.data.map((raw, i) => {
    const r = CompanyRow.safeParse(raw);
    const line = i + 2;
    if (!r.success) return { line, ok: false, errors: r.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`), action: "invalid" };
    const data = r.data;
    const errs: string[] = [];
    if (["greenhouse", "lever", "ashby", "workday", "eightfold", "apple"].includes(data.atsProvider) && !data.atsBoardId)
      errs.push(`atsBoardId is required when atsProvider is ${data.atsProvider}`);
    if (errs.length) return { line, ok: false, errors: errs, data, action: "invalid" };
    const key = data.name.toLowerCase();
    if (seen.has(key)) return { line, ok: false, errors: ["duplicate company name in file"], data, action: "duplicate-in-file" };
    seen.add(key);
    return { line, ok: true, errors: [], data, action: existing.has(key) ? "update" : "create" };
  });
  for (const e of parsed.errors) rows.push({ line: (e.row ?? 0) + 2, ok: false, errors: [e.message], action: "invalid" });
  return {
    rows,
    missingColumns,
    counts: {
      total: rows.length,
      create: rows.filter((r) => r.action === "create").length,
      update: rows.filter((r) => r.action === "update").length,
      duplicate: rows.filter((r) => r.action === "duplicate-in-file").length,
      invalid: rows.filter((r) => r.action === "invalid").length,
    },
  };
}

/**
 * Writes valid rows. Verification status from the CSV is NOT trusted: new companies start "unverified",
 * and only a successful feed retrieval in-app marks them verified.
 */
export async function importCompanyCsv(text: string) {
  const existing = await prisma.company.findMany({ select: { name: true } });
  const preview = parseCompanyCsv(text, existing.map((e) => e.name));
  if (preview.missingColumns.length) throw new Error(`CSV is missing required column(s): ${preview.missingColumns.join(", ")}`);
  let created = 0;
  let updated = 0;
  for (const r of preview.rows) {
    if (!r.ok || !r.data) continue;
    const d = r.data;
    const base = {
      website: d.website ?? null,
      careersUrl: d.careersUrl ?? null,
      tier: d.tier,
      atsProvider: d.atsProvider,
      atsBoardId: d.atsBoardId ?? null,
      notes: d.notes ?? null,
    };
    const prev = await prisma.company.findFirst({ where: { name: { equals: d.name } } });
    if (prev) {
      const boardChanged = prev.atsProvider !== d.atsProvider || prev.atsBoardId !== (d.atsBoardId ?? null);
      await prisma.company.update({
        where: { id: prev.id },
        data: { ...base, ...(boardChanged ? { verificationStatus: d.atsProvider === "unsupported" ? "unsupported" : "unverified", errorDetails: null } : {}) },
      });
      updated++;
    } else {
      await prisma.company.create({
        data: { name: d.name, ...base, verificationStatus: d.atsProvider === "unsupported" ? "unsupported" : "unverified" },
      });
      created++;
    }
  }
  return { created, updated, preview };
}

export function companiesToCsv(
  rows: {
    name: string; website: string | null; careersUrl: string | null; tier: number; atsProvider: string; atsBoardId: string | null;
    verificationStatus: string; lastAttemptedAt: Date | null; lastSuccessAt: Date | null; errorDetails: string | null; notes: string | null;
  }[],
): string {
  return Papa.unparse({
    fields: [...CSV_COLUMNS],
    data: rows.map((r) => [
      r.name, r.website ?? "", r.careersUrl ?? "", r.tier, r.atsProvider, r.atsBoardId ?? "", r.verificationStatus,
      r.lastAttemptedAt?.toISOString() ?? "", r.lastSuccessAt?.toISOString() ?? "", r.errorDetails ?? "", r.notes ?? "",
    ]),
  });
}
