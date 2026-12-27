import fs from "node:fs";
import JSZip from "jszip";
import { expect, test, type Browser, type Page } from "@playwright/test";

const person = (name: string) => ({ name, email: "", phone: "", near: "Austin, TX", industry: "automotive", industries: ["automotive"], roles: ["Automotive Technician"], specifics: [], avoid: [], workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 0, period: "year" } });
const PASSWORD = "maple river lantern";

async function newPerson(browser: Browser, name: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  expect((await page.request.post("/api/profiles", { data: person(name) })).ok()).toBe(true);
  return page;
}
const link = async (page: Page, kind: string, email: string) =>
  ((await (await page.request.get("http://localhost:3111/_links")).json()) as { kind: string; email: string; url: string }[]).filter((l) => l.kind === kind && l.email === email).at(-1)!.url;
async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("add a login, confirm it, and open the profile on another device", async ({ browser }) => {
  const laptop = await newPerson(browser, "Elena Park");
  const oldKey = (await laptop.context().cookies()).find((c) => c.name === "jh_profile")!;
  await laptop.goto("/");
  await laptop.getByTestId("add-login").click();
  // Problems show beside their fields.
  await laptop.getByRole("textbox", { name: "Email" }).fill("elena@");
  await laptop.getByRole("textbox", { name: "Password" }).fill("short");
  await laptop.getByRole("button", { name: "Add my login" }).click();
  await expect(laptop.getByText("Add 3 more characters")).toBeVisible();
  await expect(laptop.getByRole("textbox", { name: "Email" })).toBeFocused();
  await laptop.getByRole("textbox", { name: "Email" }).fill("elena@example.com");
  await laptop.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await laptop.getByRole("button", { name: "Add my login" }).click();
  await expect(laptop.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // Nothing is lost while she waits for the email.
  await laptop.goto("/");
  await expect(laptop.getByTestId("profile-switcher")).toContainText("Elena Park");

  const phone = await (await browser.newContext()).newPage();
  await logIn(phone, "elena@example.com", PASSWORD);
  await expect(phone.getByText("Confirm your email first")).toBeVisible();
  await phone.goto(await link(phone, "confirm", "elena@example.com"));
  await expect(phone.getByText("Your email is confirmed")).toBeVisible();
  expect(phone.url()).not.toContain("access_token");
  await logIn(phone, "elena@example.com", PASSWORD);
  await expect(phone.getByTestId("profile-switcher")).toContainText("Elena Park");
  await expect(phone.getByTestId("account-email")).toHaveText("elena@example.com");

  // The old browser key stops working once a login owns the profile.
  const thief = await browser.newContext();
  await thief.addCookies([oldKey]);
  expect((await thief.request.get("/api/profile/about")).status()).toBe(401);
  await laptop.goto("/");
  await expect(laptop).toHaveURL(/\/welcome/);

  await phone.getByTestId("log-out").click();
  await expect(phone).toHaveURL(/\/login/);
  await phone.goto("/");
  await expect(phone).toHaveURL(/\/welcome/);
});

test("nobody can open or remove someone else's profile", async ({ browser }) => {
  const sam = await newPerson(browser, "Sam Ortiz");
  await sam.request.post("/api/account/signup", { data: { email: "sam@example.com", password: PASSWORD } });
  await sam.goto(await link(sam, "confirm", "sam@example.com"));
  await logIn(sam, "sam@example.com", PASSWORD);
  await expect(sam.getByTestId("profile-switcher")).toContainText("Sam Ortiz");
  await expect(sam.locator("body")).not.toContainText("Elena Park");

  const stranger = await (await browser.newContext()).newPage();
  await logIn(stranger, "sam@example.com", "not the password");
  await expect(stranger.getByText("don't match")).toBeVisible();
  await stranger.context().addCookies([{ name: "jh_session", value: "made-up", url: "http://localhost:3110" }]);
  expect((await stranger.request.get("/api/profile/about")).status()).toBe(401);
  // Taking a used email doesn't hand over the profile behind it.
  const copycat = await newPerson(browser, "Copy Cat");
  await copycat.request.post("/api/account/signup", { data: { email: "sam@example.com", password: "another password" } });
  await copycat.goto("/");
  await expect(copycat.getByTestId("profile-switcher")).toContainText("Copy Cat");
  // A login has one profile.
  const second = await sam.request.post("/api/profiles", { data: person("Second Sam") });
  expect((await second.json()).error).toContain("already has a profile");
});

test("reset a forgotten password, which logs out every other browser", async ({ browser }) => {
  const other = await (await browser.newContext()).newPage();
  await logIn(other, "sam@example.com", PASSWORD);
  await expect(other.getByTestId("account-email")).toBeVisible();

  const page = await (await browser.newContext()).newPage();
  await page.goto("/forgot-password");
  await page.getByRole("textbox", { name: "Email" }).fill("sam@example.com");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText("a link is on its way")).toBeVisible();
  const url = await link(page, "reset", "sam@example.com");
  await page.goto(url);
  await page.getByRole("textbox", { name: "New password" }).fill("new maple river lantern");
  await page.getByRole("button", { name: "Save and log in" }).click();
  await expect(page.getByTestId("profile-switcher")).toContainText("Sam Ortiz");
  expect((await other.request.get("/api/profile/about")).status()).toBe(401);

  // The link works once.
  const again = await (await browser.newContext()).newPage();
  await again.goto(url);
  await again.getByRole("textbox", { name: "New password" }).fill("a third password here");
  await again.getByRole("button", { name: "Save and log in" }).click();
  await expect(again.getByText("expired or was already used")).toBeVisible();
});

test("someone who logs in without a profile gets the one they set up next", async ({ browser }) => {
  const page = await newPerson(browser, "Riley Chen");
  await page.request.post("/api/account/signup", { data: { email: "riley@example.com", password: PASSWORD } });
  await page.goto(await link(page, "confirm", "riley@example.com"));
  await logIn(page, "riley@example.com", PASSWORD);
  await expect(page.getByTestId("account-email")).toBeVisible();
  const { id } = (await page.context().cookies()).filter((c) => c.name === "jh_profile").map((c) => ({ id: c.value }))[0];
  expect((await page.request.post("/api/profiles/archive", { data: { id } })).ok()).toBe(true);
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome/);
  expect((await page.request.post("/api/profiles", { data: person("Riley Again") })).ok()).toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("profile-switcher")).toContainText("Riley Again");
  await expect(page.getByTestId("account-email")).toHaveText("riley@example.com");
});

test("a login that already exists connects to the profile open in this browser", async ({ browser }) => {
  // The login was made somewhere else, so this site has no profile for it.
  const page = await newPerson(browser, "Morgan Bell");
  const body = { email: "morgan@example.com", password: PASSWORD };
  await page.request.post("http://localhost:3111/auth/v1/signup?redirect_to=http://localhost:3110/login", { data: body, headers: { apikey: "sb_publishable_test" } });
  await page.request.get(await link(page, "confirm", body.email));
  // Signing up again sends nothing new, and says to log in instead.
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(body.email);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Add my login" }).click();
  await page.getByRole("link", { name: "log in instead" }).click();
  await logIn(page, body.email, PASSWORD);
  await expect(page.getByTestId("profile-switcher")).toContainText("Morgan Bell");
  await expect(page.getByTestId("account-email")).toHaveText(body.email);
  const phone = await (await browser.newContext()).newPage();
  await logIn(phone, body.email, PASSWORD);
  await expect(phone.getByTestId("profile-switcher")).toContainText("Morgan Bell");

  // On a shared computer, a profile waiting for someone else's email is left alone.
  const shared = await newPerson(browser, "Toni Shaw");
  await shared.request.post("/api/account/signup", { data: { email: "toni@example.com", password: PASSWORD } });
  const other = { email: "lee@example.com", password: PASSWORD };
  await shared.request.post("http://localhost:3111/auth/v1/signup?redirect_to=http://localhost:3110/login", { data: other, headers: { apikey: "sb_publishable_test" } });
  await shared.request.get(await link(shared, "confirm", other.email));
  await logIn(shared, other.email, PASSWORD);
  await expect(shared).toHaveURL(/\/welcome/);
});

/** What the Mac app's "Make a jobs file" gives, with one job. */
const jobsFile = (companyName: string, pad = 0) => ({ name: "sprung-back-jobs.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ kind: "sprung-back-jobs", version: 1, pad: "x".repeat(pad), jobs: [{
  companyName, title: "Brake Technician", description: "Repair brakes in our Austin shop. ".repeat(5), location: "Austin, TX", sourceUrl: `https://example.com/${encodeURIComponent(companyName)}`,
  application: { status: "Interviewing", notes: "Ask about the tools", updatedAt: new Date().toISOString(), history: [{ toStatus: "Applied", at: "2026-12-01T12:00:00Z" }] }, resumes: [],
}] })) });

test("bring in jobs from the Mac app, into your own profile only", async ({ browser }) => {
  const [ida, ned] = [await newPerson(browser, "Ida Moss"), await newPerson(browser, "Ned Vale")];
  await ida.goto("/settings");
  const box = ida.getByTestId("bring-in-jobs");
  await box.locator('input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(box.getByRole("alert")).toContainText("isn't a jobs file");
  // Bigger than the 10 MB that would normally be cut off on the way in.
  await box.locator('input[type="file"]').setInputFiles(jobsFile("Idas Garage", 12_000_000));
  await expect(box.getByRole("status")).toContainText("Added 1 job.");
  await ida.getByTestId("your-data").screenshot({ path: "test-results/bring-in.png" });
  await ida.setViewportSize({ width: 390, height: 800 });
  expect(await ida.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await box.screenshot({ path: "test-results/bring-in-phone.png" });
  await ida.setViewportSize({ width: 1280, height: 900 });
  await box.getByRole("link", { name: "See your applications" }).click();
  await expect(ida.locator("main")).toContainText("Idas Garage");
  await ned.goto("/applications");
  await expect(ned.locator("main")).not.toContainText("Idas Garage");
  // Making the file only works on the Mac, and bringing one in needs a profile.
  expect((await ida.request.get("/api/move-jobs")).status()).toBe(404);
  expect((await (await browser.newContext()).request.post("http://localhost:3110/api/move-jobs", { multipart: { file: jobsFile("Nobody") } })).status()).toBe(401);
});

test("download everything, then delete the profile and its login for good", async ({ browser }) => {
  const page = await newPerson(browser, "Avery Stone");
  await page.request.post("/api/account/signup", { data: { email: "avery@example.com", password: PASSWORD } });
  await page.goto(await link(page, "confirm", "avery@example.com"));
  await logIn(page, "avery@example.com", PASSWORD);
  await expect(page.getByTestId("account-email")).toBeVisible();
  const { id } = await (await page.request.post("/api/jobs", { data: { title: "Brake Technician", companyName: "=Stone Auto", location: "Austin, TX", description: "Repair brakes in our Austin shop, working with a team of technicians on cars and light trucks." } })).json();
  expect((await page.request.post(`/api/applications/${id}`, { data: { status: "Applied" } })).ok()).toBe(true);
  const folder = fs.readdirSync("storage/profiles/logins-e2e").find((f) => f.startsWith("avery-stone"))!;

  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const zip = await JSZip.loadAsync(fs.readFileSync(await (await download).path()));
  expect(await zip.file("applications.csv")!.async("string")).toContain("'=Stone Auto,Brake Technician,Applied");
  const all = await zip.file("everything.json")!.async("string");
  expect(all).toContain("Avery Stone");
  expect(all).not.toContain("Sam Ortiz");

  // A missing or wrong password deletes nothing.
  await page.getByRole("button", { name: "Delete everything…" }).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  await page.getByRole("textbox", { name: "Your password" }).fill("not the password");
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.getByText("Nothing was deleted.")).toBeVisible();
  expect(fs.existsSync(`storage/profiles/logins-e2e/${folder}`)).toBe(true);
  await page.getByTestId("your-data").screenshot({ path: "test-results/delete.png" });
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByTestId("your-data").screenshot({ path: "test-results/delete-phone.png" });

  await page.getByRole("textbox", { name: "Your password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.getByText("Your profile and everything in it are deleted.")).toBeVisible();
  await page.screenshot({ path: "test-results/deleted.png" });
  await page.waitForTimeout(3000); // The search that was running must not bring anything back.
  expect(fs.existsSync(`storage/profiles/logins-e2e/${folder}`)).toBe(false);
  expect(fs.readFileSync("storage/profiles/logins-e2e.json", "utf8")).not.toContain("Avery Stone");
  await logIn(page, "avery@example.com", PASSWORD);
  await expect(page.getByText("don't match")).toBeVisible();

  // Other people are untouched, and someone without a login can delete theirs too.
  const guest = await newPerson(browser, "Quinn Reyes");
  expect((await guest.request.delete("/api/my-data", { data: {} })).ok()).toBe(false);
  await guest.goto("/settings");
  await guest.getByRole("button", { name: "Delete everything…" }).click();
  await guest.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(guest).toHaveURL(/\/welcome/);
  const left = fs.readFileSync("storage/profiles/logins-e2e.json", "utf8");
  expect(left).not.toContain("Quinn Reyes");
  expect(left).toContain("Sam Ortiz");
});

test("change what you're looking for from the home page", async ({ browser }) => {
  const page = await newPerson(browser, "Jordan Lee");
  await page.goto("/");
  const bar = page.getByTestId("looking-for");
  await expect(bar).toContainText("Automotive Technician");
  await expect(bar).toContainText("Within 25 miles of Austin, TX");
  await bar.getByRole("link", { name: "Change" }).click();
  await expect(page.getByRole("heading", { name: "What you're looking for" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and search again" })).toBeDisabled();

  // Problems show beside the question.
  const role = page.getByRole("button", { name: "Automotive Technician", exact: true });
  await expect(role).toHaveAttribute("aria-pressed", "true");
  await role.click();
  await page.getByRole("button", { name: "Save and search again" }).click();
  await expect(page.getByText("Pick at least one role, or type your own.")).toBeVisible();

  await page.getByRole("button", { name: "Diesel Mechanic", exact: true }).click();
  await page.getByRole("radio", { name: "50 mi" }).click();
  await page.getByRole("button", { name: "Hybrid", exact: true }).click();
  await page.getByRole("button", { name: "Save and search again" }).click();
  await expect(page.getByTestId("welcome-banner")).toContainText("searching with your new choices");
  await expect(bar).toContainText("Diesel Mechanic");
  await expect(bar).toContainText("Within 50 miles of Austin, TX · On-site, Hybrid");
  await expect(page.getByTestId("profile-switcher")).toContainText("Diesel Mechanic");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "test-results/home-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/looking-for");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/search-phone.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "test-results/search.png", fullPage: true });
  await page.goto("/");
  await page.screenshot({ path: "test-results/home.png" });
});

/** The whole welcome setup, by hand, up to the login step. */
async function setUp(browser: Browser, name: string, size?: { width: number; height: number }) {
  const page = await (await browser.newContext(size ? { viewport: size } : {})).newPage();
  await page.goto("/welcome");
  await expect(page.getByTestId("wizard-login")).toBeVisible();
  await page.getByTestId("wiz-start").click();
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-name").fill(name);
  await page.getByTestId("wiz-near").fill("Austin, TX");
  await page.getByTestId("wiz-email").fill("casey@example.com");
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("industry-automotive").click();
  await page.getByTestId("wiz-next").click();
  await page.getByRole("button", { name: "Diesel Mechanic", exact: true }).click();
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-create").click();
  await expect(page.getByRole("heading", { name: "Save your profile with a login" })).toBeVisible();
  return page;
}

test("the welcome setup ends with adding a login", async ({ browser }) => {
  const page = await setUp(browser, "Casey Kim");
  await page.screenshot({ path: "test-results/last-step.png" });
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("casey@example.com");
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Add my login" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.screenshot({ path: "test-results/sent.png" });
  await page.getByRole("link", { name: "See my jobs" }).click();
  await expect(page.getByTestId("welcome-banner")).toContainText("You're all set");
  await expect(page.getByTestId("profile-switcher")).toContainText("Casey Kim");
  await page.goto(await link(page, "confirm", "casey@example.com"));
  await logIn(page, "casey@example.com", PASSWORD);
  await expect(page.getByTestId("profile-switcher")).toContainText("Casey Kim");
});

test("the login step can be skipped and added later", async ({ browser }) => {
  const page = await setUp(browser, "Drew Fox", { width: 390, height: 800 });
  await page.screenshot({ path: "test-results/last-step-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Skip for now" }).click();
  await expect(page.getByTestId("welcome-banner")).toContainText("You're all set");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByTestId("add-login")).toBeVisible();
});

/** A made-up one-page resume as a real PDF. */
async function resumePdf(browser: Browser, lines: string[]) {
  const page = await (await browser.newContext()).newPage();
  await page.setContent(lines.map((l) => `<p>${l}</p>`).join(""));
  const buffer = await page.pdf();
  await page.context().close();
  return { name: "resume.pdf", mimeType: "application/pdf", buffer };
}

test("the field and roles are picked from the resume and can be changed", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/welcome?new=1");
  await page.getByTestId("wiz-start").click();
  const upload = async (lines: string[]) => {
    await page.locator('input[type="file"]').setInputFiles(await resumePdf(browser, lines));
    await expect(page.getByRole("button", { name: "Use a different file" })).toBeVisible();
  };
  await upload(["Riley Park", "Registered Nurse", "Austin, TX", "riley@example.com", "Experience", "Registered Nurse, Hill Country Clinic, 2019 - 2025", "Cared for patients on a busy medical floor and trained new staff.", "Education", "Nursing degree, 2018"]);
  // A different file changes the guess while nothing has been picked by hand.
  await page.getByRole("button", { name: "Use a different file" }).click();
  await upload(["Riley Park", "Automotive Technician", "Austin, TX", "riley@example.com", "Experience", "Automotive Technician, Hill Country Auto, 2019 - 2025", "Repaired brakes and engines for a busy shop and trained new staff.", "Skills", "Brakes, Diagnostics"]);
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-name").fill("Riley Park");
  await page.getByTestId("wiz-near").fill("Austin, TX");
  await page.getByTestId("wiz-next").click();
  const auto = page.getByTestId("industry-automotive");
  await expect(auto).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid^="industry-"][aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByTestId("field-guess")).toContainText("Automotive & mechanics from your resume");
  await page.screenshot({ path: "test-results/guess.png" });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "test-results/guess-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Its roles start picked too, and can be changed.
  await page.getByTestId("wiz-next").click();
  const tech = page.getByRole("button", { name: "Automotive Technician", exact: true });
  await expect(tech).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("role-chips").locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByTestId("role-guess")).toContainText("Automotive Technician from your resume");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/roles-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: "test-results/roles.png" });
  await tech.click();
  await expect(page.getByTestId("role-guess")).toBeHidden();
  await tech.click();
  await page.getByRole("button", { name: /^Back/ }).click();
  await auto.click();
  await page.getByTestId("industry-trades").click();
  await expect(page.getByTestId("field-guess")).toBeHidden();
  // Going back and forth keeps their pick.
  await page.getByRole("button", { name: /^Back/ }).click();
  await page.getByTestId("wiz-next").click();
  await expect(auto).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("industry-trades")).toHaveAttribute("aria-pressed", "true");
  // Dropping the field dropped its role.
  await page.getByTestId("wiz-next").click();
  await expect(page.getByTestId("role-guess")).toBeHidden();
  await expect(page.getByText("0 of 5 picked")).toBeVisible();
});

test("levels picked in the setup decide which jobs show", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/welcome?new=1");
  await page.getByTestId("wiz-start").click();
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-name").fill("Sky Moore");
  await page.getByTestId("wiz-near").fill("Austin, TX");
  await page.getByTestId("wiz-next").click();
  // Design sits right beside software, under the same heading.
  const techGroup = page.getByRole("region", { name: "Product, design and tech" });
  await expect(techGroup.getByRole("button")).toHaveCount(5);
  await expect(page.getByRole("group", { name: "Industry" }).getByRole("heading")).toHaveCount(6);
  await page.waitForTimeout(600); // the step slides in
  await page.screenshot({ path: "test-results/fields.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "test-results/fields-phone.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await techGroup.getByTestId("industry-design").click();
  await page.getByTestId("wiz-next").click();
  await page.getByRole("button", { name: "Product Designer", exact: true }).click();
  const levels = page.getByTestId("wiz-levels");
  await levels.getByRole("button", { name: "Senior and higher" }).click();
  await expect(levels.locator('[aria-pressed="true"]')).toHaveCount(8);
  await levels.getByRole("button", { name: "Clear levels" }).click();
  await expect(levels.locator('[aria-pressed="true"]')).toHaveCount(0);
  await levels.getByRole("spinbutton", { name: "Years of experience" }).fill("12");
  await levels.getByRole("button", { name: "Principal", exact: true }).click();
  await levels.getByRole("button", { name: "Senior", exact: true }).click();
  await page.screenshot({ path: "test-results/wiz-levels.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 1100 });
  await levels.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/wiz-levels-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByTestId("wiz-next").click();
  await page.getByTestId("wiz-pay").fill("90");
  await page.getByTestId("wiz-pay-max").fill("50");
  await page.getByTestId("wiz-next").click();
  await expect(page.getByText("The second number needs to be higher than the first.")).toBeVisible();
  await page.getByTestId("wiz-pay-max").fill("120");
  await page.getByTestId("limits").getByRole("button", { name: "Regular travel" }).click();
  await page.screenshot({ path: "test-results/wiz-prefs.png", fullPage: true });
  await page.getByTestId("wiz-next").click();
  await expect(page.getByTestId("review")).toContainText("Senior, Principal");
  await expect(page.getByTestId("review")).toContainText("12 years");
  await expect(page.getByTestId("review")).toContainText("$90–$120 an hour");
  await expect(page.getByTestId("review")).toContainText("Can't do: regular travel");
  await page.screenshot({ path: "test-results/wiz-review.png", fullPage: true });
  await page.getByTestId("wiz-create").click();
  await page.getByRole("link", { name: "Skip for now" }).click();
  await expect(page.getByTestId("looking-for")).toContainText("Senior, Principal");

  const mark = "Levels Test Co";
  for (const title of ["Senior Product Designer", "Principal Product Designer", "Product Designer", "Junior Product Designer"]) {
    const r = await page.request.post("/api/jobs", { data: { title, companyName: mark, location: "Austin, TX", description: `${title} in Austin, TX. Work on site with product and engineering on Figma prototypes and research for our customers.` } });
    expect(r.ok(), await r.text()).toBe(true);
  }
  await page.goto(`/jobs?company=${encodeURIComponent(mark)}`);
  const rows = page.getByTestId("job-row");
  await expect(rows).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Junior Product Designer" })).toBeHidden();
  await page.screenshot({ path: "test-results/jobs-levels.png" });
  await page.getByTestId("active-filters").getByRole("link", { name: /Your levels: Senior, Principal/ }).click();
  await expect(rows).toHaveCount(4);

  // Changing it later works the same way.
  await page.goto("/looking-for");
  await expect(page.getByRole("spinbutton", { name: "Years of experience" })).toHaveValue("12");
  await expect(page.getByTestId("wiz-pay-max")).toHaveValue("120");
  await page.screenshot({ path: "test-results/search-new.png", fullPage: true });
  await page.getByRole("button", { name: "Entry level or junior", exact: true }).click();
  await page.getByRole("button", { name: "Save and search again" }).click();
  await expect(page.getByTestId("looking-for")).toContainText("Entry level or junior, Senior, Principal");
  await page.goto(`/jobs?company=${encodeURIComponent(mark)}`);
  await expect(rows).toHaveCount(4);
});

test("Bounce only ever sees the jobs of the person asking", async ({ browser }) => {
  const add = async (page: Page, companyName: string) => (await (await page.request.post("/api/jobs", { data: { title: "Automotive Technician", companyName, location: "Austin, TX", description: "Repair brakes and engines in our Austin shop with a team of technicians. ".repeat(4) } })).json()).id as string;
  const ask = (page: Page, data: object) => page.request.post("/api/bounce", { data });
  const [ana, ben] = [await newPerson(browser, "Ana Bounce"), await newPerson(browser, "Ben Bounce")];
  const [anas, bens] = [await add(ana, "Anas Garage"), await add(ben, "Bens Garage")];
  await ana.request.post(`/api/applications/${anas}`, { data: { status: "Applied" } });

  expect((await ask(ana, { action: "job", id: anas })).ok()).toBe(true);
  expect((await ask(ben, { action: "job", id: anas })).ok()).toBe(false);
  expect((await ask(ana, { action: "job", id: bens })).ok()).toBe(false);
  for (const action of ["today", "matches", "applications"]) {
    expect(await (await ask(ben, { action })).text()).not.toContain("Anas Garage");
    expect(await (await ask(ana, { action })).text()).not.toContain("Bens Garage");
  }
  expect(await (await ask(ana, { action: "applications" })).text()).toContain("Anas Garage");
  // The Friday review is theirs alone too.
  await ana.goto("/review");
  await expect(ana.getByRole("region", { name: "Sent" })).toContainText("Anas Garage");
  await ben.goto("/review");
  await expect(ben.getByTestId("week-line")).toContainText("quiet week");
  await expect(ben.locator("main")).not.toContainText("Anas Garage");
  // Nor can they change it.
  for (const data of [{ accept: { do: "stage", jobId: anas, stage: "Rejected" } }, { accept: { do: "note", jobId: anas, text: "Hi" } }, { suggest: { do: "resume", jobId: anas } }, { takeBack: { undo: "note", jobId: anas, text: "Hi" } }]) {
    expect((await ask(ben, data)).status()).toBe(400);
  }
  expect((await ask(ana, { accept: { do: "note", jobId: anas, text: "Hi" } })).ok()).toBe(true);
  // Saving and undoing work on the hosted copy, where the database is reached differently.
  const moved = await ask(ana, { accept: { do: "stage", jobId: anas, stage: "Rejected" } });
  expect(await moved.json()).toMatchObject({ text: "Moved Anas Garage to Rejected.", from: "Applied" });
  const { undo } = (await moved.json()) as { undo: object };
  expect((await ask(ben, { takeBack: undo })).status()).toBe(400);
  expect(await (await ask(ana, { takeBack: undo })).json()).toEqual({ text: "Put Anas Garage back to Applied." });
  expect(await (await ask(ana, { takeBack: { undo: "note", jobId: anas, text: "Hi" } })).json()).toEqual({ text: "Took the note off Anas Garage." });
  // Someone with no profile gets nothing.
  expect((await (await browser.newContext()).request.post("http://localhost:3110/api/bounce", { data: { action: "today" } })).status()).toBe(401);
});
