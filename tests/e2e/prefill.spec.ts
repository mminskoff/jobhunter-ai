import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { prefillApplication, type Applicant } from "../../src/lib/apps/autofill";

// Fake applicant: tests never use the real profile.
const A: Applicant = {
  firstName: "Test", lastName: "Person", email: "test.person@example.com", phone: "555-0100",
  website: "https://example.com", linkedin: "https://www.linkedin.com/in/test-person", location: "Hoboken, NJ", currentCompany: "Acme",
};
const resume = path.join(os.tmpdir(), "Test_Person_Resume.pdf");
test.beforeAll(() => fs.writeFileSync(resume, "%PDF-1.4\n%fake\n"));

// Any submit is recorded so the tests can prove nothing was submitted.
const GUARD = `<script>window.__submitted=false;document.addEventListener('submit',e=>{window.__submitted=true;e.preventDefault()},true)</script>`;

const GREENHOUSE = `${GUARD}<form id="application-form">
  <div><label for="first_name">First Name<span>*</span></label><input id="first_name" name="first_name" type="text" aria-required="true"></div>
  <div><label for="last_name">Last Name<span>*</span></label><input id="last_name" name="last_name" type="text" aria-required="true"></div>
  <div><label for="preferred_name">Preferred First Name</label><input id="preferred_name" type="text"></div>
  <div><label for="email">Email<span>*</span></label><input id="email" type="text" aria-required="true"></div>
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
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_name">Name<span>*</span></label><input id="_systemfield_name" name="_systemfield_name" required></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_email">Email<span>*</span></label><input id="_systemfield_email" type="email" required></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="ph">Phone Number</label><input id="ph" type="tel"></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="_systemfield_resume">Resume<span>*</span></label><input id="_systemfield_resume" type="file" style="display:none" required><button type="button">Upload File</button></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="li">LinkedIn</label><input id="li"></div>
  <div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title" for="gh">GitHub</label><input id="gh"></div>
  <div class="ashby-application-form-field-entry"><fieldset><legend>Do you require sponsorship?*</legend><label><input type="radio" name="sp" value="y" required>Yes</label><label><input type="radio" name="sp" value="n">No</label></fieldset></div>
  <button type="submit">Submit Application</button></form>\`},300)</script>`;

const val = (page: Page, sel: string) => page.locator(sel).inputValue();
const fileName = (page: Page, sel: string) => page.locator(sel).evaluate((el) => (el as HTMLInputElement).files?.[0]?.name ?? null);

test("Greenhouse-style form: fills contact fields and resume, leaves the rest, never submits", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  const r = await prefillApplication(page, A, resume);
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
  await expect(page.locator("#jobhunter-banner")).toContainText("click Submit yourself");
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("Lever-style form: full name, company, links", async ({ page }) => {
  await page.setContent(LEVER);
  const r = await prefillApplication(page, A, resume);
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
  const r = await prefillApplication(page, { ...A, github: undefined }, resume);
  expect(await val(page, "#_systemfield_name")).toBe("Test Person");
  expect(await val(page, "#_systemfield_email")).toBe(A.email);
  expect(await val(page, "#ph")).toBe(A.phone);
  expect(await val(page, "#li")).toBe(A.linkedin);
  expect(await val(page, "#gh")).toBe(""); // no GitHub given → left blank
  expect(await fileName(page, "#_systemfield_resume")).toBe("Test_Person_Resume.pdf");
  expect(await page.locator('input[name="sp"]:checked').count()).toBe(0);
  expect(r.needsYou.join(" | ")).toMatch(/sponsorship/);
  expect(await page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted)).toBe(false);
});

test("dry run reports but changes nothing; no resume means a clear warning", async ({ page }) => {
  await page.setContent(GREENHOUSE);
  const r = await prefillApplication(page, A, null, { dryRun: true });
  expect(r.filled.map((f) => f.field)).toEqual(expect.arrayContaining(["firstName", "lastName", "email", "phone", "linkedin", "website"]));
  expect(await val(page, "#first_name")).toBe("");
  expect(r.warnings.join(" ")).toMatch(/No approved resume/);
  await expect(page.locator("#jobhunter-banner")).toHaveCount(0);
});
