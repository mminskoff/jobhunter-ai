import { ArrowUpRight } from "lucide-react";
import { ActionButton } from "@/components/client";

type CaseRow = { slug: string; title: string; url: string; tags: string; years: string; fetchedAt: string; sent: number; positive: number };

/** Portfolio case studies imported from your site, and how each has done when sent with applications. */
export function PortfolioPanel({ site, cases, minSends }: { site: string | null; cases: CaseRow[]; minSends: number }) {
  const last = cases.reduce<string | null>((a, c) => (!a || c.fetchedAt > a ? c.fetchedAt : a), null);
  return (
    <section id="portfolio" className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-3 scroll-mt-4" aria-label="Portfolio">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Portfolio case studies</h2>
          <p className="text-muted-foreground">
            {site ? <>Read from <b>{site.replace(/^https?:\/\//, "")}</b>, the website on your resume.</> : "Add your portfolio website to your resume to import case studies."}
            {" "}Each job page then picks the 2 that fit best. Importing is free; picking costs about 3¢ per job.
          </p>
        </div>
        {site && <ActionButton url="/api/portfolio/import" label={cases.length ? "Re-import" : "Import case studies"} busyLabel="Reading your site…" variant={cases.length ? "tertiary" : "secondary"} testId="import-portfolio" />}
      </div>
      {cases.length > 0 && (
        <>
          <ul className="divide-y rounded-xl border">
            {cases.map((c) => (
              <li key={c.slug} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">{c.title}<ArrowUpRight className="size-3" /></a>
                  <div className="text-xs text-muted-foreground">{[c.tags, c.years].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  {c.sent ? <><b className="text-foreground">{c.positive} of {c.sent}</b> reached a screen</> : "Not sent yet"}
                  {c.sent > 0 && c.sent < minSends && <div>{minSends - c.sent} more sends before it counts</div>}
                </div>
              </li>
            ))}
          </ul>
          {last && <p className="text-xs text-muted-foreground">Last imported {new Date(last).toLocaleString()}. Re-import after you update your site.</p>}
        </>
      )}
    </section>
  );
}
