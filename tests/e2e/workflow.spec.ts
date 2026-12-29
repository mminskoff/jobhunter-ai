import { expect, test, type Page } from "@playwright/test";

// In dev mode a page's client JS may still be compiling when it first renders; clicks before
// hydration are dropped. Wait for the network to go quiet before interacting.
const settle = (page: Page) => page.waitForLoadState("networkidle");

// A pasted job (no network needed) taken through the whole workflow:
// add → match → tailor → claim validation → approve → export → guided Apply step → Applied → persists.
const JD = `Senior Product Designer, Design Systems

We're looking for a senior product designer to lead our design system and shape AI agent experiences in our enterprise SaaS platform.

Responsibilities
- Own components, patterns, and documentation for the design system
- Drive adoption across product and engineering partners
- Design agentic workflows with human-in-the-loop review and error recovery
- Champion accessibility (WCAG 2.1)

Requirements
- 8+ years of product design experience
- Deep Figma expertise including variables
- Experience with complex workflows and internal tools`;

test("full workflow on a pasted job", async ({ page }) => {
  // 1. Add a job by pasting its description.
  await page.goto("/jobs/new");
  await settle(page);
  await page.fill("#companyName", "E2E Test Co");
  await page.fill("#title", "Senior Product Designer, Design Systems");
  await page.fill("#location", "New York, NY");
  await page.selectOption("#remoteType", "hybrid");
  await page.fill("#description", JD);
  await page.getByRole("button", { name: "Save job" }).click();
  // First hits compile routes in dev mode, so allow extra time for the initial page loads.
  await expect(page.getByTestId("job-title")).toHaveText("Senior Product Designer, Design Systems", { timeout: 90_000 });
  const jobUrl = page.url();

  // 2. The match is explained component by component.
  await expect(page.getByRole("region", { name: "Match explanation" })).toContainText("Role relevance");
  await expect(page.getByRole("region", { name: "Match explanation" })).toContainText("Title matches target family: Design Systems");

  // 3. Tailor (deterministic mode — no API key in the e2e server).
  await settle(page);
  await page.getByTestId("tailor").click();
  await page.waitForURL(/\/studio\/[a-z0-9]+$/, { timeout: 90_000 });
  await expect(page.getByRole("tab", { name: /Changes only/ })).toBeVisible();
  await settle(page);

  // The review opens on the changes-only diff; reorders are listed there.
  await expect(page.getByRole("tab", { name: /Changes only/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("change-card").first()).toBeVisible();

  // Screening check: coverage of the posting's terms and the parser's view.
  await page.getByRole("tab", { name: "Screening check" }).click();
  await expect(page.getByTestId("coverage-summary")).toContainText("Must-haves:");
  await expect(page.getByTestId("coverage-row").first()).toBeVisible();
  await page.getByTestId("parser-view").locator("summary").click();
  await expect(page.getByTestId("parser-view")).toContainText("EXPERIENCE");

  // 4. An invented claim is blocked: edit a bullet to add a metric and a technology not in the resume.
  await page.getByRole("tab", { name: "Full resume side by side" }).click();
  await page.getByRole("button", { name: "edit", exact: true }).first().click();
  const box = page.getByRole("textbox").first();
  await box.fill("Led Ink and increased conversion 40% by rebuilding it in React.");
  await page.getByRole("button", { name: "Save as change" }).click();
  await expect(page.getByText(/Metric "40%" does not appear/)).toBeVisible();
  await expect(page.getByText(/Mentions "react"/)).toBeVisible();
  const restore = page.getByRole("button", { name: "Restore original" });
  await restore.click();
  await expect(page.getByText(/Metric "40%" does not appear/)).toHaveCount(0);

  // 4b. The Pages tab draws the original and the draft as real PDF pages.
  await page.getByRole("tab", { name: "Pages" }).click();
  await expect(page.getByTestId("pages-note")).toContainText("accepted changes only");
  await expect(page.getByRole("region", { name: "Original resume pages" }).getByTestId("pdf-page").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Tailored resume pages" }).getByTestId("pdf-page").first()).toBeVisible();
  await expect(page.getByRole("img", { name: /Tailored resume, page 1 of \d/ })).toBeVisible();
  await page.getByRole("tab", { name: /Changes only/ }).click();

  // 5. Accept safe changes, approve, export.
  // Approve stays disabled, and says why, until every change is decided.
  await expect(page.getByTestId("approve")).toBeDisabled();
  await expect(page.getByTestId("approve")).toHaveText(/^Decide \d+ changes? to approve$/);
  await expect(page.getByTestId("next-step")).toContainText("still pending");
  await page.getByRole("button", { name: "Accept all changes with no issues" }).click();
  await expect(page.getByTestId("approve")).toHaveText("Approve final draft");
  await expect(page.getByTestId("next-step")).toContainText("Ready.");
  await page.getByTestId("approve").click();
  await expect(page.getByText("Approved — locked")).toBeVisible();
  await expect(page.getByTestId("steps").locator('[aria-current="step"]')).toHaveText(/Export/);
  await page.getByTestId("export").click();
  const exports = page.getByTestId("exports");
  await expect(exports).toContainText("Michael_Minskoff_Resume.pdf");
  await expect(exports).toContainText("Michael_Minskoff_Resume.docx");
  await expect(exports.getByText("validated", { exact: true })).toHaveCount(2);

  // 6. The PDF downloads with the expected name.
  const [download] = await Promise.all([page.waitForEvent("download"), exports.getByRole("link", { name: /\.pdf$/ }).click()]);
  expect(download.suggestedFilename()).toBe("Michael_Minskoff_Resume.pdf");

  // 7. Mark Applied; it persists across a reload and shows on Applications.
  await page.goto(jobUrl);
  await settle(page);
  await expect(page.getByTestId("status-select")).toHaveValue("Ready to Apply");
  // The guided flow is on its last step: open the application, fill it, submit yourself, then record it.
  const flow = page.getByTestId("apply-flow");
  await expect(flow.locator('[aria-current="step"]')).toHaveText(/Apply/);
  await expect(flow).toContainText("Michael_Minskoff_Resume.pdf");
  await page.getByTestId("mark-applied").click();
  await expect(flow).toContainText(/Applied on/);
  await expect(page.getByTestId("status-select")).toHaveValue("Applied");
  await expect(page.locator("#appliedAt")).not.toHaveValue("");
  await page.reload();
  await expect(page.getByTestId("status-select")).toHaveValue("Applied");
  await page.goto("/applications");
  await expect(page.getByTestId("application-row").filter({ hasText: "E2E Test Co" })).toBeVisible();

  // 8. Cover letter (no API key → free template quoting real bullets) passes the claim check.
  await page.goto(jobUrl);
  await settle(page);
  await expect(page.getByTestId("interview-prep")).toContainText("Needs an API key");
  await page.getByTestId("draft-cover-letter").click();
  await expect(page.getByTestId("letter-ok")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Cover letter text" })).toHaveValue(/^Dear E2E Test Co hiring team,/);

  // 9. Overview shows follow-ups and the pipeline; Settings shows spend with no API calls.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Pipeline" })).toContainText("Applied");
  // Follow-ups only show up when there are some.
  await expect(page.getByTestId("do-next")).not.toContainText("Follow up with");
  await expect(page.getByTestId("followups")).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByTestId("spend-month")).toHaveText("$0.00");
});

test("adding and removing someone you know from a job", async ({ page }) => {
  await page.goto("/jobs/new");
  await settle(page);
  await page.fill("#companyName", "Know Someone Co");
  await page.fill("#title", "Product Designer");
  await page.fill("#description", JD);
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByTestId("job-title")).toHaveText("Product Designer", { timeout: 90_000 });
  await settle(page);
  const card = page.getByRole("region", { name: "Who you know here" });
  await expect(card.getByTestId("known-link")).toHaveAttribute("href", /linkedin\.com.*Know\+Someone\+Co.*%22F%22/);

  // Problems show beside the field and nothing is saved.
  await card.getByRole("button", { name: "Add someone" }).click();
  await card.getByLabel("LinkedIn profile link").fill("https://example.com/ada");
  await card.getByRole("button", { name: "Save person" }).click();
  await expect(card.getByText("Enter their name.")).toBeVisible();
  await expect(card.getByText(/isn't a LinkedIn profile link/)).toBeVisible();
  await expect(card.getByLabel("Name", { exact: true })).toBeFocused();

  await card.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
  await card.getByLabel("LinkedIn profile link").fill("linkedin.com/in/ada-example");
  await card.getByRole("button", { name: "Save person" }).click();
  await expect(card.getByText("Saved Ada Lovelace.")).toBeVisible();
  await expect(card.getByTestId("contact")).toContainText("Ada Lovelace");
  await card.getByRole("button", { name: "Ask for referral" }).click();
  await expect(card.getByLabel("Referral message to Ada")).toHaveValue(/Hi Ada[\s\S]*Product Designer role at Know Someone Co/);

  page.on("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Remove Ada" }).click();
  await expect(card.getByTestId("contact")).toHaveCount(0);
});

test("company CSV import shows a preview before committing", async ({ page }) => {
  await page.goto("/companies");
  await settle(page);
  await page.getByRole("button", { name: "Import companies from CSV…" }).click();
  const csv = "name,website,careersUrl,tier,atsProvider,atsBoardId\nE2E Board Co,https://example.com,,2,greenhouse,e2eboardco\nFigma,https://figma.com,,1,greenhouse,figma\nE2E Board Co,https://example.com,,2,greenhouse,e2eboardco\n";
  await page.locator('input[type="file"]').setInputFiles({ name: "companies.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Preview" }).click();
  // Figma already exists (update), the repeated row is a duplicate, nothing is written yet.
  await expect(page.getByText("1 new · 1 update · 1 duplicate · 0 invalid")).toBeVisible();
  await page.getByRole("button", { name: "Import valid rows" }).click();
  await expect(page.getByText(/^Imported: 1 created/)).toBeVisible(); // leaving sooner can cancel it
  await page.goto("/companies?q=E2E");
  await expect(page.getByTestId("company-row").filter({ hasText: "E2E Board Co" })).toContainText("Not checked yet");
});

test("the resume, its lines and tailored resumes live in My profile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Resume Studio" })).toHaveCount(0);
  await page.goto("/studio"); // an old bookmark
  await expect(page).toHaveURL(/\/profile#resume$/);
  await settle(page);
  // Folded until asked for, and it opens from the keyboard.
  const lines = page.getByTestId("resume-lines");
  await expect(lines.getByTestId("fact").first()).toBeHidden();
  await lines.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(lines.getByTestId("fact").first()).toBeVisible();
  await lines.getByRole("button", { name: "Add line" }).click();
  await expect(lines.getByText("Type the line first, then add it.")).toBeVisible();
  await lines.getByLabel("Add a line").fill("Mentored two junior designers.");
  await lines.getByRole("button", { name: "Add line" }).click();
  const mine = lines.getByTestId("fact").filter({ hasText: "Mentored two junior designers." });
  await expect(mine).toBeVisible();
  await mine.getByRole("button", { name: /^Edit/ }).click();
  await lines.getByLabel("Edit this line").fill("Mentored three junior designers.");
  await lines.getByRole("button", { name: "Save line" }).click();
  await expect(lines.getByTestId("fact").filter({ hasText: "Mentored three junior designers." })).toBeVisible();
  // A tailored resume opens its review page.
  const tailored = page.getByTestId("tailored-resumes");
  await tailored.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/studio\/\w+/);
  await expect(page.getByRole("heading", { name: "Review tailored resume" })).toBeVisible();
});

test("My profile saves your info and feeds the cover letter", async ({ page }) => {
  await page.goto("/profile");
  await settle(page);
  await expect(page.getByTestId("pdf-page").first()).toBeVisible({ timeout: 60_000 });

  // Problems show beside the field and nothing is saved.
  const details = page.getByRole("region", { name: "Your details" });
  const email = await details.getByLabel("Email").inputValue();
  await details.getByLabel("Email").fill("nope");
  await details.getByRole("button", { name: "Save details" }).click();
  await expect(details.getByLabel("Email")).toBeFocused();
  await expect(details.getByText("Saved")).toHaveCount(0);
  await details.getByLabel("Email").fill(email);
  await details.getByLabel("Where you live").fill("Austin, TX");
  await details.getByRole("button", { name: "Save details" }).click();
  await expect(details.getByText("Saved")).toBeVisible();

  const about = page.getByRole("region", { name: "About me" });
  await about.getByLabel("Bio").fill("I mentor new designers.");
  await about.getByRole("button", { name: "Save about me" }).click();
  await expect(about.getByText("Saved")).toBeVisible();

  const letter = page.getByRole("region", { name: "General cover letter" });
  await letter.getByLabel("Your letter").fill("Dear [Company], I'd love the [Role] role. [Add a story]");
  await letter.getByRole("button", { name: "Save letter" }).click();
  await expect(page.getByRole("link", { name: "General cover letter (added)" })).toBeVisible();

  await page.reload();
  await settle(page);
  await expect(about.getByLabel("Bio")).toHaveValue("I mentor new designers.");
  await expect(details.getByLabel("Where you live")).toHaveValue("Austin, TX");

  // Saving Settings doesn't undo it.
  await page.goto("/settings");
  await settle(page);
  await page.getByRole("button", { name: /^Save/ }).last().click();
  await settle(page);
  await page.goto("/profile");
  await expect(details.getByLabel("Where you live")).toHaveValue("Austin, TX");

  await page.goto("/jobs/new");
  await settle(page);
  await page.fill("#companyName", "Letter Test Co");
  await page.fill("#title", "Product Designer");
  await page.fill("#description", JD);
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByTestId("job-title")).toHaveText("Product Designer", { timeout: 90_000 });
  await settle(page);
  await page.getByTestId("use-general-letter").click();
  await expect(page.getByRole("textbox", { name: "Cover letter text" })).toHaveValue("Dear Letter Test Co, I'd love the Product Designer role. [Add a story]");
  await expect(page.getByTestId("letter-general")).toBeVisible();
});

test("jobs can be filtered to one or more levels", async ({ page, request }) => {
  const mark = `Levelco ${Date.now()}`;
  for (const title of ["Senior Product Designer", "Principal Product Designer", "Product Designer"]) {
    const r = await request.post("/api/jobs", { data: { title, companyName: mark, location: "Remote - US", description: `${title} for our design system. Remote in the United States. Work with product and engineering on Figma components.` } });
    expect(r.ok(), await r.text()).toBe(true);
  }
  await page.goto(`/jobs?company=${encodeURIComponent(mark)}`);
  await settle(page);
  const rows = page.getByTestId("job-row");
  const filters = page.getByTestId("filters-button");
  const levels = page.getByTestId("levels");
  const on = page.getByTestId("active-filters");
  await expect(rows).toHaveCount(3);
  await expect(levels).toBeHidden();
  await filters.click();
  await levels.getByRole("checkbox", { name: /^Senior/ }).check();
  await levels.getByRole("checkbox", { name: /^Principal/ }).check();
  await page.getByRole("button", { name: "Show jobs" }).click();
  await expect(rows).toHaveCount(2);
  await expect(page).toHaveURL(/seniority=senior(%2C|,)principal/);
  await expect(levels).toBeHidden();
  await expect(filters).toBeFocused();
  // Searching keeps the levels, and the levels keep the search.
  await page.getByLabel("Search jobs", { exact: true }).fill("Principal");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(page).toHaveURL(/seniority=senior/);
  // Each filter that's on can be cleared by itself.
  await on.getByRole("link", { name: /“Principal”/ }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByLabel("Search jobs", { exact: true })).toHaveValue("");
  await on.getByRole("link", { name: /Senior$/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Principal Product Designer");
  await on.getByRole("link", { name: /Principal$/ }).click();
  await expect(rows).toHaveCount(3);
});

test("the same job shows once, and the tracked one is never hidden", async ({ page, request }) => {
  const mark = `Repeatco ${Date.now()}`;
  const ids: string[] = [];
  for (const [title, location] of [["Senior Product Designer", "Remote - US"], ["Senior Product Designer", "New York, NY"], ["Senior Product Designer", "Jersey City, NJ"], ["Staff Product Designer", "Remote - US"]]) {
    const r = await request.post("/api/jobs", { data: { title, companyName: mark, location, description: `${title} for our design system. Work with product and engineering on Figma components in the United States.` } });
    ids.push((await r.json()).id);
  }
  const url = `/jobs?company=${encodeURIComponent(mark)}`;
  const rows = page.getByTestId("job-row");
  await page.goto(url);
  await settle(page);
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("showing")).toHaveText("2 jobs");
  await page.getByTestId("repeats").click();
  await expect(rows).toHaveCount(3);
  await expect(page.getByTestId("showing")).toHaveText("3 jobs");
  // Applying to one city keeps that one in the list.
  expect((await request.post(`/api/applications/${ids[2]}`, { data: { status: "Applied" } })).ok()).toBe(true);
  await page.goto(url);
  await expect(rows).toHaveCount(2);
  await expect(page.locator('[data-status="Applied"]')).toContainText("Jersey City, NJ");
  // Overview's numbers match the lists they open.
  await page.goto("/");
  for (const label of [/open .*jobs$/, /strong matches$/]) {
    const link = page.getByRole("link", { name: label });
    const n = (await link.innerText()).match(/\d+/)![0];
    await page.goto((await link.getAttribute("href"))!);
    await expect(page.getByTestId("showing")).toHaveText(new RegExp(`(^|of )${n} jobs?$`));
    await page.goto("/");
  }
  // "Applied" counts jobs that moved on to an interview too, and opens all of them.
  expect((await request.post(`/api/applications/${ids[0]}`, { data: { status: "Interviewing" } })).ok()).toBe(true);
  await page.goto("/");
  const applied = page.getByRole("list", { name: "Your numbers" }).getByRole("link", { name: /applied$/ });
  const sent = Number((await applied.innerText()).match(/\d+/)![0]);
  expect(sent).toBeGreaterThanOrEqual(2);
  await applied.click();
  await expect(page.getByLabel("Stage", { exact: true }).locator("option:checked")).toHaveText(`All applied (${sent})`);
  await expect(page.getByTestId("application-row")).toHaveCount(sent);
});

test("Applications: grouped by stage, updated one at a time, and fits a small phone", async ({ page, request }) => {
  const co = `Stageco ${Date.now()}`;
  const ids: string[] = [];
  for (const [title, status] of [["Staff Product Designer, International Telecommunications", "Applied"], ["Senior Product Designer, Growth", "Interviewing"], ["Lead Product Designer, Mobile", "Rejected"]]) {
    const r = await request.post("/api/jobs", { data: { title, companyName: co, location: "Remote - US", description: `${title}. Lead our design system with engineers in the United States. Figma and accessibility.` } });
    const { id } = await r.json();
    ids.push(id);
    expect((await request.post(`/api/applications/${id}`, { data: { status } })).ok()).toBe(true);
  }
  const saved = async (id: string) => (await (await request.get(`/jobs/${id}`)).text());
  await page.goto("/applications");
  await settle(page);
  const mine = page.getByTestId("application-row").filter({ hasText: co });
  const group = (name: string) => page.getByRole("region", { name }).getByTestId("application-row").filter({ hasText: co });
  // People talking to you come first, and closed ones have their own list.
  await expect(mine).toHaveCount(2);
  await expect(mine.first()).toContainText("Growth");
  await expect(group("Waiting to hear back")).toHaveCount(1);

  // Each tab's number is how many it lists.
  for (const name of ["Open", "Closed"]) {
    const tab = page.getByRole("navigation", { name: "Which applications" }).getByRole("link", { name: new RegExp(`^${name}`) });
    const n = Number((await tab.innerText()).match(/\d+/)![0]);
    await page.goto((await tab.getAttribute("href"))!);
    await expect(page.getByTestId("application-row")).toHaveCount(n);
  }
  await expect(mine).toHaveCount(1);
  await expect(mine).toContainText("Lead Product Designer");

  // By keyboard on a small phone: open, cancel, then change the stage and add a note.
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/applications");
  await settle(page);
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await fits();
  const update = page.getByRole("button", { name: /^Update Staff Product Designer, International/ }).last();
  const form = page.getByTestId("update-form");
  await update.focus();
  await page.keyboard.press("Enter");
  await expect(form.getByLabel("Stage")).toBeFocused();
  await fits();
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await expect(update).toBeFocused();
  await page.keyboard.press("Enter");
  await form.getByLabel("Stage").selectOption("Recruiter Screen");
  await form.getByLabel("Notes").fill("Ask about the team");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("saved")).toHaveText(`Saved. ${co} is now Recruiter Screen`);
  await expect(group("Talking with you")).toHaveCount(2);
  await expect(group("Talking with you").filter({ hasText: "Ask about the team" })).toContainText("Recruiter Screen");
  await expect(form).toHaveCount(0);
  await expect(update).toBeFocused();
  expect(await saved(ids[0])).toContain("Ask about the team");

  // The stage menu opens one stage, and the address can be shared.
  await page.getByLabel("Stage", { exact: true }).selectOption({ label: await page.getByLabel("Stage", { exact: true }).locator("option", { hasText: /^Rejected/ }).innerText() });
  await expect(page).toHaveURL(/status=Rejected/);
  await expect(mine).toHaveCount(1);
  await fits();
});

test("the Jobs page works with a keyboard and on a small phone", async ({ page, request }) => {
  const long = "Principal Product Designer, International Telecommunications and Infrastructure Platform";
  await request.post("/api/jobs", { data: { title: long, companyName: "Longname Test Co", location: "Remote - US", description: `${long}. Lead our design system with engineers in the United States. Figma and accessibility.` } });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/jobs?minScore=1&sort=newest&dir=asc");
  await settle(page);
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await fits();
  // A reversed order from an older link still says what it is.
  await expect(page.getByLabel("Sort by")).toHaveValue("reversed");
  await page.getByLabel("Search jobs", { exact: true }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const filters = page.getByTestId("filters-button");
  await expect(filters).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("filter-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("filter-panel")).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(filters).toHaveAttribute("aria-expanded", "true");
  await fits();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Match", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("filter-panel")).toBeHidden();
  await expect(filters).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\?sort=newest&dir=asc$/);
  await page.getByLabel("Sort by").selectOption("company");
  await expect(page).toHaveURL(/\/jobs\?sort=company$/);
  await expect(page.getByLabel("Sort by")).toHaveValue("company");
});

test("the sidebar search finds jobs and companies", async ({ page, request }) => {
  const res = await request.post("/api/jobs", { data: { title: "Lighthouse Keeper", companyName: "Findable Test Co", location: "Portland, ME", description: "Keep the light on. ".repeat(20) } });
  expect(res.ok()).toBe(true);
  await page.goto("/");
  await page.getByTestId("search-sidebar").fill("Findable");
  await page.getByTestId("search-sidebar").press("Enter");
  await expect(page).toHaveURL(/\/search\?q=Findable/);
  await expect(page.getByRole("heading", { name: "Search", exact: true })).toBeVisible();
  await expect(page.getByTestId("search-jobs")).toContainText("Lighthouse Keeper");
  await page.getByTestId("search-large").fill("Anthropic");
  await page.getByTestId("search-large").press("Enter");
  await expect(page.getByTestId("search-companies")).toContainText("Anthropic");
});
