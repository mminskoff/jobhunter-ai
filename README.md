# JobHunter AI

A local, private app for finding senior design jobs, explaining how well each one matches your resume, tailoring the resume per job without inventing anything, and tracking applications. It never submits an application for you.

## Quick start

```bash
npm install
npm run setup        # creates prisma/dev.db, imports data/companies.csv and your resume
npm run dev          # http://localhost:3000
```

Then open **Companies → Refresh all feeds** to pull current postings (≈2 minutes for ~120 public job boards), or run `npm run refresh:top` to refresh tier-1 companies from the command line.

Requires Node 20+.

## Environment variables (`.env`, see `.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | SQLite file, default `file:./dev.db` (relative to `prisma/`) |
| `ANTHROPIC_API_KEY` | no | Enables LLM-assisted tailoring and the trust judge. Without it, tailoring is deterministic (reorders verified bullets and skills; wording unchanged). Using it incurs API charges. |
| `LLM_MODEL` | no | Overrides the model (default `claude-opus-5-5`) |
| `JUDGE_MODEL` | no | Model for the trust judge (default: same as `LLM_MODEL`) |

No secrets are stored in code. `.env` is gitignored.

## How it works

One orchestrator (`src/lib/orchestrator.ts`) coordinates six modules:

| Module | Where | What it does |
|---|---|---|
| Job Scout | `src/lib/scout/` | Greenhouse, Lever and Ashby public APIs with a polite per-host rate limiter. Normalizes, dedupes, marks vanished jobs closed (never deletes). Distinguishes unsupported ATS, invalid board, temporary feed error, rate-limited, and verified-with-no-matches. Manual entry by URL (ATS API → JSON-LD → page text; respects robots.txt, stops at CAPTCHA/login) or by pasting a description. |
| Match Analyst | `src/lib/match/`, `src/lib/roles.ts` | Explainable 0–100 score: role 25, skills 30, seniority 15, domain 15, compensation 10, location 5 (all editable). Unknown pay or location is excluded and the other weights re-normalized, never penalized. Remote roles restricted to states that don't include NJ are flagged. |
| Resume Tailor | `src/lib/tailor/tailor.ts`, `llm.ts` | Proposes reordering and (with an API key) rewording. Every change cites resume fact IDs. |
| Resume Validator | `src/lib/tailor/validate.ts` | Blocks metrics, technologies, proper nouns, years-of-experience and management claims that aren't in the cited facts. |
| Trust judge | `src/lib/tailor/trust.ts`, `llm.ts` | An LLM reviews every rewrite against its sources, told which job each fact came from, on five checks: backed by your resume, credited to the right job, numbers exact, no inflated ownership or scope, same meaning. It also rates job fit 1–5. Any failed check blocks the change; an unsure verdict asks you to read it; the rest are marked safe to skim. When you edit wording and an API key is set, the judge re-checks your version too (about $0.01 per edit). |
| Screening check | `src/lib/tailor/screening.ts` | Shows how a keyword or AI screener sees a tailored resume: the posting's must-have terms marked as in their words, related wording (posting says X, you say Y), dropped by a rewrite, or not on your resume (never added). Plus the plain text a parser pulls from your exported PDF. |
| Application Assistant | `extension/` (Chrome), `src/lib/apps/fill-dom.ts`, `apply.ts`, `/api/fill` | Each job page is one guided path: **Tailor → Review & approve → Export → Apply**. On the Apply step, **Open application** opens the real form in your own Chrome; clicking the **JobHunter ✓** toolbar button fills name, email, phone, website/portfolio, LinkedIn, location and current company, and attaches that job's approved PDF. It finds the form inside embedded Greenhouse/Lever/Ashby frames and ignores other boxes on the page (like newsletter signups). Work authorization, sponsorship, salary, demographics and custom questions are always left for you, and it **never submits**. The on-page panel lists what's left and has an "I submitted it" button that marks the job Applied. One-time setup: Settings → Fill button. |
| Application Tracker | `src/lib/apps/tracker.ts` | 10 statuses with full history. |

**Your resume is the source of truth.** It's copied read-only to `storage/originals/` and parsed into a master profile where every fact has an ID (e.g. `AB-2`), a source reference, and a status (verified / user-confirmed / unverified / AI suggestion). The original file is never modified.

**Export** renders PDF (pdfkit + Inter) and DOCX in a template that matches the original resume's layout, then reopens both files to verify every fact, section and the page count. Files are named `Michael_Minskoff_<Company>_<Role>_Resume.pdf/.docx` and saved in `exports/<versionId>/`.

## Screens

Overview · Jobs (search and filters) · Job detail (guided Apply steps, match explanation, tracking) · Resume review (opens on a changes-only diff with judge verdicts, problems first; tabs for the full side-by-side and the screening check) · Add job · Companies (CSV import with preview, sample download, refresh) · Resume Studio (master profile, side-by-side review) · Applications · Settings (weights, title terms, seniority, domains, pay reference, location).

The UI uses [shadcn/ui](https://ui.shadcn.com) components (Radix, new-york style) in `src/components/ui/`, themed through the CSS variables in `src/app/globals.css` (`--primary` is the JobHunter blue). App-specific shared pieces live in `src/components/common.tsx` and `src/components/client.tsx`. Forms that rely on native submission use `NativeSelect` rather than the Radix select. Add a component with `npx shadcn@latest add <name>`.

## Companies CSV

`data/companies.csv` holds 198 real companies. Board IDs were found by probing public ATS APIs (`npm run probe:ats`); none are invented. Imported rows always start as "not checked yet". A feed is marked verified only after a successful fetch.

## Tests

```bash
npm test             # unit tests (Vitest), offline, uses prisma/test.db
npm run test:live    # hits real Greenhouse/Lever/Ashby endpoints
npm run eval:judge   # calibrates the trust judge on planted mistakes (API key, ~$0.12 per run)
npm run test:e2e     # Playwright: full workflow in Chromium on port 3100 with its own prisma/e2e.db
npm run typecheck
npm run build
```

The first e2e run needs `npx playwright install chromium`. Playwright is only used for tests; the app itself never drives a browser.

After changing `src/lib/apps/fill-dom.ts`, run `npm run build:extension` to rebuild `extension/fill.js`, then reload the extension in chrome://extensions.

## Limitations

- Only Greenhouse, Lever and Ashby feeds are automated; Workday, iCIMS, custom career sites, etc. are marked unsupported (use Add job).
- Lever and Ashby boards are matched by slug, which can't always be confirmed against the company name; the CSV notes flag these.
- Without an API key, tailoring only reorders verified content; it doesn't rewrite wording.
- The trust judge is an LLM and can be wrong. On the calibration set (11 planted mistakes, 6 faithful rewrites, 3 runs) it caught 33/33 mistakes and flagged 3/18 faithful rewrites for reading. That set is small, so read anything that's blocked or marked "read this one", and spot-check the rest now and then.
- Scores are a prioritization aid built from keyword and taxonomy matching, not a prediction of hiring outcomes.
- Seniority and pay come from what the posting says; many postings don't disclose pay.

## Not in version 1

Automatic submission, CAPTCHA handling, logged-in job sites (LinkedIn etc.), cover-letter generation, scheduled background refresh, multi-user support.
