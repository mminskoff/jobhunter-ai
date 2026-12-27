# JobHunter AI

A local, private app for finding senior design jobs, explaining how well each one matches your resume, tailoring the resume per job without inventing anything, and tracking applications. It never submits an application for you.

## Quick start

```bash
npm install
npm run setup        # creates prisma/dev.db, imports data/companies.csv and your resume
npm run dev          # http://localhost:3001 (development)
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
| Application Assistant | `extension/` (Chrome), `src/lib/apps/fill-dom.ts`, `apply.ts`, `/api/fill` | Each job page is one guided path: **Tailor → Review & approve → Export → Apply**. On the Apply step, **Open application** opens the real form in your own Chrome; clicking the **JobHunter ✓** toolbar button fills name, email, phone, website/portfolio, LinkedIn, location and current company, and attaches that job's approved PDF. It finds the form inside embedded Greenhouse/Lever/Ashby frames and ignores other boxes on the page (like newsletter signups). On **Workday** it also fills each step of the multi-step form, picks dropdowns you've saved an answer for (state, phone type, voluntary self-identification) and adds your Work Experience entries (title, company, description) from your resume; dates are left for you, and it never presses Save and Continue. Jobs without an approved tailored resume get your master resume unchanged. Work authorization, sponsorship, salary, demographics and custom questions are always left for you, and it **never submits**. The on-page panel lists what's left and has an "I submitted it" button that marks the job Applied. One-time setup: Settings → Fill button. |
| Application Tracker | `src/lib/apps/tracker.ts`, `followups.ts` | 10 statuses with full history. Overview lists follow-ups due (7 quiet days after applying, 5 during interviews; "I followed up" resets the clock) and jobs in interviews. |
| Career sites | `src/lib/scout/careers.ts` | Companies not on Greenhouse/Lever/Ashby: **Workday** (board `tenant/wdN/site`, e.g. Salesforce, Autodesk, PayPal, Capital One), **Eightfold** (`host/domain`, e.g. Netflix) and **Apple** (`us`). Uses each site's own public job search, checks robots.txt first, paces requests, keeps only design titles, and reports blocks honestly (a site that returns a web page instead of data is a feed error, never worked around). Amazon is intentionally skipped. |
| Funding signals | `src/lib/companies/funding.ts`, `src/components/signals.tsx` | Flags recently funded and venture-backed startups from their own job postings, keeping the exact sentence as proof. Jobs has **Recently funded** and **Funded startups** filters. Re-checked on every refresh, job add or description edit. |
| Daily refresh | `src/lib/scout/bulk.ts`, `daily.ts`, `src/instrumentation.ts` | While the app runs it checks hourly and refreshes every feed once a day; new good matches show on Overview. Toggle in Settings, or `JOBHUNTER_AUTO_REFRESH=0`. |
| Interview prep | `src/lib/prep/interview.ts` | On a job page, **Research interview prep** asks Claude to search the web for how the company interviews designers (process, what they look for, reported questions, portfolio tips, candidate reports), then structures it with a confidence level. Links are limited to pages the search actually returned. Cached per company; about $0.30–0.50 per company. |
| Cover letters | `src/lib/coverletter.ts` | Drafts from verified resume facts only; each paragraph cites its facts (or the posting for the opening/closing) and goes through the same validator as tailored resumes. Without an API key (or when paused) it uses a free template that quotes your most relevant bullets as written. About $0.03–0.10 each. |
| API spend | `src/lib/spend.ts`, Settings → API spend | Every paid call is logged with its estimated cost. Settings shows this month's total by feature, a monthly cap (default $25; reaching it stops paid calls and tailoring falls back to deterministic mode), and a pause switch per feature. |

**Your resume is the source of truth.** It's copied read-only to `storage/originals/` and parsed into a master profile where every fact has an ID (e.g. `AB-2`), a source reference, and a status (verified / user-confirmed / unverified / AI suggestion). The original file is never modified.

**Export** renders PDF (pdfkit + Inter) and DOCX in a template that matches the original resume's layout, then reopens both files to verify every fact, section and the page count. Files are named `Michael_Minskoff_<Company>_<Role>_Resume.pdf/.docx` and saved in `exports/<versionId>/`.

## Screens

Overview · Jobs (search and filters) · Job detail (guided Apply steps, match explanation, tracking) · Resume review (opens on a changes-only diff with judge verdicts, problems first; tabs for the full side-by-side and the screening check) · Add job · Companies (CSV import with preview, sample download, refresh) · My profile (details, bio, resume and its lines, tailored resumes, cover letter, common answers) · Applications · Settings (weights, title terms, seniority, domains, pay reference, location).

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

- Feeds are automated for Greenhouse, Lever, Ashby, Workday, Eightfold and Apple. iCIMS and other custom career sites are marked unsupported (use Add job).
- Lever and Ashby boards are matched by slug, which can't always be confirmed against the company name; the CSV notes flag these.
- Without an API key, tailoring only reorders verified content; it doesn't rewrite wording.
- The trust judge is an LLM and can be wrong. On the calibration set (11 planted mistakes, 6 faithful rewrites, 3 runs) it caught 33/33 mistakes and flagged 3/18 faithful rewrites for reading. That set is small, so read anything that's blocked or marked "read this one", and spot-check the rest now and then.
- Scores are a prioritization aid built from keyword and taxonomy matching, not a prediction of hiring outcomes.
- Seniority and pay come from what the posting says; many postings don't disclose pay.

## Not in version 1

Automatic submission, CAPTCHA handling, logged-in job sites, multi-user support.
