import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { Applicant, FillData, FillReport } from "../../src/lib/apps/fill-dom";

// These run the real extension/fill.js (what the Chrome extension injects) on fake application forms.

// Fake applicant: tests never use the real profile.
const A: Applicant = {
  firstName: "Test", lastName: "Person", email: "test.person@example.com", phone: "555-0100",
  website: "https://example.com", linkedin: "https://www.linkedin.com/in/test-person", location: "Hoboken, NJ", currentCompany: "Acme",
};
const resume = { filename: "Test_Person_Resume.pdf", base64: Buffer.from("%PDF-1.4\n%fake\n").toString("base64") };
const job = { id: "job1", title: "Senior Product Designer", company: "Acme", status: "Ready to Apply" };
const FILL_JS = path.join(__dirname, "../../extension/fill.js");

/** Inject the extension's filler and run it, like clicking the toolbar button. Marking Applied is recorded, not sent. */
async function fill(page: Page, data: Partial<FillData> & { applicant: Applicant }): Promise<FillReport> {
  await page.addScriptTag({ path: FILL_JS });
  return page.evaluate((d) => {
    const w = window as unknown as { __marked?: string; __jobhunterFill: (d: unknown, cb?: () => Promise<string>) => FillReport };
    return w.__jobhunterFill(d, async () => { w.__marked = "yes"; return "Marked"; });
  }, { job, resume, appUrl: "http://localhost:3000", ...data });
}

// Any submit is recorded so the tests can prove nothing was submitted.
const GUARD = `<script>window.__submitted=false;document.addEventListener('submit',e=>{window.__submitted=true;e.preventDefault()},true)</script>`;

const GREENHOUSE = `${GUARD}<form id="application-form">
  <div><label for="first_name">First Name<span>*</span></label><input id="first_name" name="first_name" type="text" aria-required="true"></div>
  <div><label for="last_name">Last Name<span>*</span></label><input id="last_name" name="last_name" type="text" aria-required="true"></div>
  <div><label for="preferred_name">Preferred First Name</label><input id="preferred_name" type="text"></div>
  <div><label for="email">Email<span>*</span></label><input id="email" type="text" aria-required="true"><script>document.getElementById("email").addEventListener("input",e=>window.__emailEvent=e.target.value)</script></div>
  <div><label for="phone">Phone</label><input id="phone" type="tel"></div>
  <div><label for="resume">Resume/CV<span>*</span></label><input id="resume" type="file" aria-required="true"></div>
  <div><label for="cover_letter">Cover Letter</label><input id="cover_letter" type="file"></div>
  <div><label for="question_1">LinkedIn Profile</label><input id="question_1" type="text"></div>
  <div><label for="question_2">Website</label><input id="question_2" type="text"></div>
  <div><label for="question_3">Are you legally authorized to work in the United States?*</label><select id="question_3" aria-required="true"><option></option><option>Yes</option><option>No</option></select></div>
  <div><label for="question_4">Will you now or in the future require visa sponsorship?*</label><select id="question_4" aria-required="true"><option></option><option>Yes</option></select></div>
  <div><label for="question_5">Why do you want to work here?*</label><textarea id="question_5" aria-required="true"></textarea></div>
  <div><label for="question_6">Desired salary</label><input id="question_6" type="text"></div>
  <div><label for="gender">Gender</label><select id="gender"><option></option><option>Decline</option></select></div>
  <div><label for="ref_email">Referrer's email</label><input id="ref_email" type="email"></div>
  <button type="submit">Submit application</button>
</form>`;

const LEVER = `${GUARD}<form>
  <div class="application-question"><div class="application-label">Resume/CV ✱</div><div class="application-field"><input type="file" name="resume" required></div></div>
  <div class="application-question"><div class="application-label">Full name ✱</div><div class="application-field"><input type="text" name="name" required></div></div>
  <div class="application-question"><div class="application-label">Email ✱</div><div class="application-field"><input type="email" name="email" required></div></div>
  <div class="application-question"><div class="application-label">Phone</div><div class="application-field"><input type="text" name="phone"></div></div>
  <div class="application-question"><div class="application-label">Current location</div><div class="application-field"><input type="text" name="location"></div></div>
  <div class="application-question"><div class="application-label">Current company</div><div class="application-field"><input type="text" name="org"></div></div>
  <div class="application-question"><div class="application-label">LinkedIn URL</div><div class="application-field"><input type="text" name="urls[LinkedIn]"></div></div>
  <div class="application-question"><div class="application-label">Portfolio URL</div><div class="application-field"><input type="text" name="urls[Portfolio]"></div></div>
  <div class="application-question"><div class="application-label">Additional information</div><div class="application-field"><textarea name="comments"></textarea></div></div>
  <button type="submit">Submit application</button>
</form>`;

// Ashby renders client-side, so build the form after load like the real page does.
const ASHBY = `${GUARD}<div id="root"></div><script>setTimeout(()=>{document.getElementById('root').innerHTML=\`<form>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_name">Legal First and Last Name<span>*</span></label><input id="_systemfield_name" name="_systemfield_name" required></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_email">Email<span>*</span></label><input id="_systemfield_email" type="email" required></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="ph">Phone Number</label><input id="ph" type="tel"></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_resume">Resume<span>*</span></label><input id="_systemfield_resume" type="file" style="display:none" required><button type="button">Upload File</button></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="li">LinkedIn</label><input id="li"></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="gh">GitHub</label><input id="gh"></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="emp">Current or most recent employer</label><input id="emp"></div>
  <textarea id="g-recaptcha-response" name="g-recaptcha-response" class="g-recaptcha-response"></textarea>
  <div class="ashby-application-form-field-entry"><fieldset><legend>Do you require sponsorship?*</legend><label><input type="radio" name="sp" value="y" required>Yes</label><label><input type="radio" name="sp" value="n">No</label></fieldset></div>
  <button type="submit">Submit Application</button></form>\`},300)</script>`;

// Voluntary self-identification as Greenhouse (selects) and Lever (radio groups) render it.
const EEO = `${GUARD}<form>
  <div><label for="first_name">First Name*</label><input id="first_name" aria-required="true"></div>
  <div><label for="gender">Gender</label><select id="gender"><option value="">Please select</option><option value="1">Female</option><option value="2">Male</option><option value="3">Decline To Self Identify</option></select></div>
  <div><label for="hispanic">Are you Hispanic/Latino?</label><select id="hispanic"><option value="">Please select</option><option value="y">Yes</option><option value="n">No</option><option value="d">Decline To Self Identify</option></select></div>
  <div><label for="race">Please identify your race</label><select id="race"><option value="">Please select</option><option value="a">Asian</option><option value="w">White</option><option value="d">Decline To Self Identify</option></select></div>
  <div class="application-question"><div class="application-label">Veteran status</div><div class="application-field"><ul>
    <li><label><input type="radio" name="eeo[veteran]" value="pv">I identify as one or more of the classifications of protected veteran</label></li>
    <li><label><input type="radio" name="eeo[veteran]" value="nv">I am not a protected veteran</label></li>
    <li><label><input type="radio" name="eeo[veteran]" value="d">I don't wish to answer</label></li></ul></div></div>
  <div><label for="disability">Disability Status</label><select id="disability"><option value="">Please select</option><option value="y">Yes, I have a disability</option><option value="n">No, I do not have a disability</option><option value="d">I do not want to answer</option></select></div>
  <div><label for="orientation">Sexual orientation</label><select id="orientation"><option value="">Please select</option><option value="s">Straight</option></select></div>
  <div><label for="auth">Are you legally authorized to work in the United States?</label><select id="auth"><option value=""></option><option value="y">Yes</option></select></div>
  <button type="submit">Submit application</button>
</form>`;

const val = (page: Page, sel: string) => page.locator(sel).inputValue();
const fileName = (page: Page, sel: string) => page.locator(sel).evaluate((el) => (el as HTMLInputElement).files?.[0]?.name ?? null);

test("Greenhouse-style form: fills contact fields and resume, leaves the rest, never submits", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  const r = await fill(page, { applicant: A });
  expect(await val(page, "#first_name")).toBe("Test");
  expect(await val(page, "#last_name")).toBe("Person");
  expect(await val(page, "#preferred_name")).toBe("");
  expect(await val(page, "#email")).toBe("test.person@example.com");
  expect(await val(page, "#phone")).toBe("555-0100");
  expect(await val(page, "#question_1")).toBe(A.linkedin);
  expect(await val(page, "#question_2")).toBe(A.website);
  expect(await val(page, "#question_6")).toBe(""); // salary: never filled
  expect(await val(page, "#ref_email")).toBe(""); // someone else's email
  expect(await fileName(page, "#resume")).toBe("Test_Person_Resume.pdf");
  expect(await fileName(page, "#cover_letter")).toBeNull();
  expect(await val(page, "#question_3")).toBe(""); // work authorization untouched
  expect(r.needsYou.join(" | ")).toMatch(/authorized to work/);
  expect(r.needsYou.join(" | ")).toMatch(/sponsorship/);
  expect(r.needsYou.join(" | ")).toMatch(/Why do you want/);
  expect(r.needsYou.join(" | ")).not.toMatch(/Resume/);
  expect(r.skipped.join(" | ")).toMatch(/Gender/);
  // Frameworks like React only see a value when an input event fires, as typing would.
  expect(await page.evaluate(() => (window as unknown as { __emailEvent: string }).__emailEvent)).toBe("test.person@example.com");
  const banner = page.locator("#jobhunter-banner");
  await expect(banner).toContainText("Senior Product Designer · Acme");
  await expect(banner).toContainText("Attached Test_Person_Resume.pdf");
  await expect(banner).toContainText("press the site's Submit button yourself");
  await expect(banner).toContainText("Still for you (3)");
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("Lever-style form: full name, company, links", async ({ page }) => {
  await page.setContent(LEVER);
  const r = await fill(page, { applicant: A });
  expect(await val(page, 'input[name="name"]')).toBe("Test Person");
  expect(await val(page, 'input[name="email"]')).toBe(A.email);
  expect(await val(page, 'input[name="phone"]')).toBe(A.phone);
  expect(await val(page, 'input[name="location"]')).toBe("Hoboken, NJ");
  expect(await val(page, 'input[name="org"]')).toBe("Acme");
  expect(await val(page, 'input[name="urls[LinkedIn]"]')).toBe(A.linkedin);
  expect(await val(page, 'input[name="urls[Portfolio]"]')).toBe(A.website);
  expect(await val(page, 'textarea[name="comments"]')).toBe("");
  expect(await fileName(page, 'input[name="resume"]')).toBe("Test_Person_Resume.pdf");
  expect(r.needsYou).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("Ashby-style form rendered after load: fills once it appears; radios left alone", async ({ page }) => {
  await page.setContent(ASHBY);
  await page.waitForSelector('input[type="email"]');
  const r = await fill(page, { applicant: { ...A, github: undefined } });
  expect(await val(page, "#_systemfield_name")).toBe("Test Person");
  expect(await val(page, "#_systemfield_email")).toBe(A.email);
  expect(await val(page, "#ph")).toBe(A.phone);
  expect(await val(page, "#li")).toBe(A.linkedin);
  expect(await val(page, "#gh")).toBe(""); // no GitHub given → left blank
  expect(await val(page, "#emp")).toBe("Acme");
  expect(await val(page, "#g-recaptcha-response")).toBe(""); // CAPTCHA fields are never touched
  expect(await fileName(page, "#_systemfield_resume")).toBe("Test_Person_Resume.pdf");
  expect(await page.locator('input[name="sp"]:checked').count()).toBe(0);
  expect(r.needsYou.join(" | ")).toMatch(/sponsorship/);
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("no approved resume or no matching job: contact details only, with a clear note", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  const r = await fill(page, { applicant: A, job: null, resume: null });
  expect(await val(page, "#first_name")).toBe("Test");
  expect(await fileName(page, "#resume")).toBeNull();
  expect(r.warnings.join(" ")).toMatch(/No approved resume/);
  await expect(page.locator("#jobhunter-banner")).toContainText("isn't one of your saved jobs");
  await expect(page.getByRole("button", { name: /mark as Applied/ })).toHaveCount(0);
});

test("'I submitted it' only records Applied in JobHunter and never touches the form", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  await fill(page, { applicant: A });
  await page.getByRole("button", { name: "I submitted it: mark as Applied" }).click();
  await expect(page.getByRole("button", { name: "Marked" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __marked?: string }).__marked)).toBe("yes");
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("pressing Fill twice doesn't duplicate the panel or overwrite your edits", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  await fill(page, { applicant: A });
  await page.fill("#email", "edited@example.com");
  await fill(page, { applicant: A });
  expect(await val(page, "#email")).toBe("edited@example.com");
  await expect(page.locator("#jobhunter-banner")).toHaveCount(1);
});

test("self-identification: answers only what you saved, leaves the rest, never submits", async ({ page }) => {
  await page.setContent(EEO);
  const r = await fill(page, { applicant: { ...A, selfId: { gender: "male", race: "white", veteran: "not" } } });
  expect(await val(page, "#gender")).toBe("2"); // Male, not Female
  expect(await val(page, "#race")).toBe("w");
  expect(await page.locator('input[name="eeo[veteran]"]:checked').getAttribute("value")).toBe("nv");
  expect(await val(page, "#hispanic")).toBe(""); // no saved answer: left for you
  expect(await val(page, "#disability")).toBe("");
  expect(await val(page, "#orientation")).toBe(""); // never answered
  expect(await val(page, "#auth")).toBe(""); // work authorization: never answered
  expect(r.filled.map((f) => f.field).sort()).toEqual(["firstName", "gender", "race", "veteran"]);
  expect(r.skipped.join(" | ")).toMatch(/Hispanic/);
  expect(r.skipped.join(" | ")).toMatch(/Disability/);
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});
