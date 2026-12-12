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

// Workday-style steps: real Workday draws dropdowns as buttons that open a listbox of options.
// This mimics that markup (data-automation-id, aria-haspopup="listbox", role="option").
const WD_LISTBOX = `<script>
document.addEventListener('click', (e) => {
  const opt = e.target.closest('[role="option"]');
  if (opt) { const b = document.getElementById(opt.parentElement.dataset.for); b.textContent = opt.textContent; opt.parentElement.remove(); return; }
  const btn = e.target.closest('button[aria-haspopup="listbox"]');
  if (!btn) return;
  document.querySelectorAll('[role="listbox"]').forEach((l) => l.remove());
  setTimeout(() => {
    const ul = document.createElement('ul'); ul.setAttribute('role', 'listbox'); ul.dataset.for = btn.id;
    for (const t of JSON.parse(btn.dataset.options)) { const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = t; ul.appendChild(li); }
    document.body.appendChild(ul);
  }, 120);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('[role="listbox"]').forEach((l) => l.remove()); });
</script>`;
const wdSelect = (id: string, label: string, options: string[], required = true) =>
  `<div><label for="${id}">${label}${required ? "<abbr>*</abbr>" : ""}</label><button type="button" id="${id}" aria-haspopup="listbox" aria-label="${label} Select One${required ? " Required" : ""}" data-options='${JSON.stringify(options)}'>Select One</button></div>`;
const STATES = ["Alabama", "New Jersey", "New York"];

const WD_INFO = `${GUARD}${WD_LISTBOX}<div data-automation-id="applyFlowPage"><h2>My Information</h2>
  ${wdSelect("source", "How Did You Hear About Us?", ["LinkedIn", "Indeed"])}
  <fieldset><legend>Have you previously worked for Etsy?*</legend><label><input type="radio" name="prev" value="y" aria-required="true">Yes</label><label><input type="radio" name="prev" value="n">No</label></fieldset>
  ${wdSelect("country", "Country", ["United States of America", "Canada"], true).replace("Select One</button>", "United States of America</button>")}
  <div><label for="fn">Given Name(s)*</label><input id="fn" data-automation-id="legalNameSection_firstName" aria-required="true"></div>
  <div><label for="ln">Family Name*</label><input id="ln" data-automation-id="legalNameSection_lastName" aria-required="true"></div>
  <div><label for="a1">Address Line 1*</label><input id="a1" data-automation-id="addressSection_addressLine1" aria-required="true"></div>
  <div><label for="city">City*</label><input id="city" data-automation-id="addressSection_city" aria-required="true"></div>
  ${wdSelect("state", "State", STATES)}
  <div><label for="zip">Postal Code*</label><input id="zip" data-automation-id="addressSection_postalCode" aria-required="true"></div>
  <div><label for="em">Email Address*</label><input id="em" data-automation-id="email" aria-required="true"></div>
  ${wdSelect("device", "Phone Device Type", ["Landline", "Mobile"])}
  <div><label for="ph">Phone Number*</label><input id="ph" data-automation-id="phone-number" aria-required="true"></div>
  <button type="submit" data-automation-id="bottom-navigation-next-button">Save and Continue</button></div>`;

const WD_AUTOFILL = `${GUARD}<div data-automation-id="applyFlowPage"><h2>Autofill with Resume</h2>
  <div data-automation-id="file-upload-drop-zone"><button type="button">Select files</button><input type="file" data-automation-id="file-upload-input-ref" style="display:none"></div></div>`;

const WD_EEO = `${GUARD}${WD_LISTBOX}<div data-automation-id="applyFlowPage"><h2>Voluntary Disclosures</h2>
  ${wdSelect("gender", "Please select your gender", ["Female", "Male", "I do not wish to answer"])}
  ${wdSelect("eth", "Please select the ethnicity which most accurately describes how you identify yourself", ["Asian (Not Hispanic or Latino)", "Hispanic or Latino", "White (Not Hispanic or Latino)", "I do not wish to answer"])}
  ${wdSelect("vet", "Please select the veteran status which most accurately describes your relationship with the military", ["I am not a veteran", "I am not a protected veteran", "I identify as one or more of the classifications of protected veteran", "I do not wish to self-identify"])}
  <div><input type="checkbox" id="terms" aria-required="true"><label for="terms">I have read and consent to the terms and conditions*</label></div></div>`;

const WD_DISABILITY = `${GUARD}<div data-automation-id="applyFlowPage"><h2>Voluntary Self-Identification of Disability</h2>
  <div><label for="nm">Name*</label><input id="nm" data-automation-id="name" aria-required="true"></div>
  <div><label>Date*</label><input data-automation-id="dateSectionMonth-input" aria-label="Month"><input data-automation-id="dateSectionDay-input" aria-label="Day"><input data-automation-id="dateSectionYear-input" aria-label="Year"></div>
  <div role="group" aria-label="Please check one of the boxes below">
    <div><input type="checkbox" id="d1"><label for="d1">Yes, I have a disability (or previously had a disability)</label></div>
    <div><input type="checkbox" id="d2"><label for="d2">No, I do not have a disability and have not had one in the past</label></div>
    <div><input type="checkbox" id="d3"><label for="d3">I do not want to answer</label></div></div></div>`;

const ME: Applicant = { ...A, location: "Montclair, NJ", address: "1 Test St", postalCode: "07042", selfId: { gender: "male", race: "white", hispanic: "no", veteran: "not", disability: "no" } };
const btnText = (page: Page, id: string) => page.locator(`#${id}`).innerText();
const submitted = (page: Page) => page.evaluate(() => (window as unknown as { __submitted: boolean }).__submitted);

test("Workday My Information: fills name, address, state and phone type; leaves source and past-employment for you", async ({ page }) => {
  await page.setContent(WD_INFO);
  const r = await fill(page, { applicant: ME });
  expect(await val(page, "#fn")).toBe("Test");
  expect(await val(page, "#ln")).toBe("Person");
  expect(await val(page, "#a1")).toBe("1 Test St");
  expect(await val(page, "#city")).toBe("Montclair");
  expect(await val(page, "#zip")).toBe("07042");
  expect(await val(page, "#em")).toBe(A.email);
  expect(await val(page, "#ph")).toBe(A.phone);
  expect(await btnText(page, "state")).toBe("New Jersey");
  expect(await btnText(page, "device")).toBe("Mobile");
  expect(await btnText(page, "source")).toBe("Select One"); // how did you hear: yours
  expect(await btnText(page, "country")).toBe("United States of America"); // already set: untouched
  expect(await page.locator('input[name="prev"]:checked').count()).toBe(0);
  expect(r.needsYou.join(" | ")).toMatch(/How Did You Hear/);
  expect(r.needsYou.join(" | ")).toMatch(/previously worked/);
  expect(await page.locator('[role="listbox"]').count()).toBe(0); // no dropdown left open
  await expect(page.locator("#jobhunter-banner")).toContainText("press Fill again on each step");
  expect(await submitted(page)).toBe(false);
});

test("Workday Autofill with Resume: attaches your resume to the hidden upload input", async ({ page }) => {
  await page.setContent(WD_AUTOFILL);
  const r = await fill(page, { applicant: ME, resume: { ...resume, kind: "master" } });
  expect(await fileName(page, '[data-automation-id="file-upload-input-ref"]')).toBe("Test_Person_Resume.pdf");
  expect(r.resumeKind).toBe("master");
  await expect(page.locator("#jobhunter-banner")).toContainText("(your master resume)");
});

test("Workday Voluntary Disclosures: answers saved self-ID dropdowns, never the consent box", async ({ page }) => {
  await page.setContent(WD_EEO);
  const r = await fill(page, { applicant: ME });
  expect(await btnText(page, "gender")).toBe("Male");
  expect(await btnText(page, "eth")).toBe("White (Not Hispanic or Latino)");
  expect(await btnText(page, "vet")).toBe("I am not a protected veteran"); // your saved wording, not "not a veteran"
  expect(await page.locator("#terms").isChecked()).toBe(false);
  expect(r.needsYou.join(" | ")).toMatch(/consent/);
  expect(await submitted(page)).toBe(false);
});

test("Workday self-ID dropdowns with no saved answer are left alone", async ({ page }) => {
  await page.setContent(WD_EEO);
  await fill(page, { applicant: { ...ME, selfId: {} } });
  expect(await btnText(page, "gender")).toBe("Select One");
  expect(await btnText(page, "vet")).toBe("Select One");
});

test("Workday disability page: ticks your saved answer, your name, and today's date", async ({ page }) => {
  await page.setContent(WD_DISABILITY);
  await fill(page, { applicant: ME });
  expect(await page.locator("#d2").isChecked()).toBe(true);
  expect(await page.locator("#d1").isChecked()).toBe(false);
  expect(await page.locator("#d3").isChecked()).toBe(false);
  expect(await val(page, "#nm")).toBe("Test Person");
  const now = new Date();
  expect(await val(page, '[data-automation-id="dateSectionYear-input"]')).toBe(String(now.getFullYear()));
  expect(await val(page, '[data-automation-id="dateSectionMonth-input"]')).toBe(String(now.getMonth() + 1).padStart(2, "0"));
});

// Workday My Experience: each "Add" draws one more entry (job title, company, location, dates, description).
const WD_EXPERIENCE = (prefilled: boolean) => `${GUARD}<div data-automation-id="applyFlowPage"><h2>My Experience</h2>
  <div role="group" id="we"><h3>Work Experience</h3><div id="entries">${prefilled ? `<div class="entry"><h4>Work Experience 1</h4>
    <label for="t0">Job Title*</label><input id="t0" data-automation-id="jobTitle" aria-required="true" value="Senior UX Designer">
    <label for="c0">Company*</label><input id="c0" data-automation-id="company" aria-required="true" value="Amazon (Buy with Prime)">
    <label for="l0">Location</label><input id="l0" data-automation-id="location">
    <label for="m0">From*</label><input id="m0" data-automation-id="dateSectionMonth-input" aria-required="true">
    <label for="d0">Role Description</label><textarea id="d0" data-automation-id="description">From the resume parser</textarea></div>` : ""}</div>
    <button type="button" id="add" data-automation-id="add-button">Add</button></div>
  <div role="group"><h3>Education</h3><button type="button" id="addEdu">Add</button></div>
  <div><label for="li">LinkedIn</label><input id="li" data-automation-id="linkedinQuestion"></div>
  <button type="submit" data-automation-id="bottom-navigation-next-button">Save and Continue</button>
  <script>
    let n = 10;
    document.getElementById('add').addEventListener('click', () => setTimeout(() => {
      const i = n++; const d = document.createElement('div'); d.className = 'entry';
      d.innerHTML = '<h4>Work Experience</h4><label for="t'+i+'">Job Title*</label><input id="t'+i+'" data-automation-id="jobTitle" aria-required="true">' +
        '<label for="c'+i+'">Company*</label><input id="c'+i+'" data-automation-id="company" aria-required="true">' +
        '<label for="l'+i+'">Location</label><input id="l'+i+'" data-automation-id="location">' +
        '<label for="m'+i+'">From*</label><input id="m'+i+'" data-automation-id="dateSectionMonth-input" aria-required="true">' +
        '<label for="d'+i+'">Role Description</label><textarea id="d'+i+'" data-automation-id="description"></textarea>';
      document.getElementById('entries').appendChild(d);
    }, 100));
    document.getElementById('addEdu').addEventListener('click', () => { window.__eduAdded = true; });
  </script></div>`;

const JOBS = [
  { title: "Senior Product Designer, Design Systems", company: "Amazon Business", description: "• Led a design system\n• Shipped agent behaviors" },
  { title: "Senior UX Designer", company: "Amazon – Buy with Prime", description: "• Owned the design system" },
  { title: "UX Designer", company: "Amplify", description: "Owned a learning game experience." },
];

test("Workday Work Experience: adds an entry per resume job with title, company and description; dates and location stay yours", async ({ page }) => {
  await page.setContent(WD_EXPERIENCE(false));
  const r = await fill(page, { applicant: { ...ME, currentCompany: "Acme", experience: JOBS } });
  const entries = page.locator(".entry");
  await expect(entries).toHaveCount(3);
  expect(await entries.nth(0).locator('[data-automation-id="jobTitle"]').inputValue()).toBe(JOBS[0].title);
  expect(await entries.nth(0).locator('[data-automation-id="company"]').inputValue()).toBe("Amazon Business"); // not your "current company"
  expect(await entries.nth(0).locator("textarea").inputValue()).toBe(JOBS[0].description);
  expect(await entries.nth(2).locator('[data-automation-id="company"]').inputValue()).toBe("Amplify");
  for (let i = 0; i < 3; i++) {
    expect(await entries.nth(i).locator('[data-automation-id="location"]').inputValue()).toBe(""); // not your home location
    expect(await entries.nth(i).locator('[data-automation-id="dateSectionMonth-input"]').inputValue()).toBe(""); // dates: yours
  }
  expect(await val(page, "#li")).toBe(A.linkedin);
  expect(r.needsYou.join(" | ")).toMatch(/From/);
  expect(r.needsYou.join(" | ")).not.toMatch(/Job Title|Company/);
  expect(await page.evaluate(() => (window as unknown as { __eduAdded?: boolean }).__eduAdded)).toBeFalsy(); // Education's Add untouched
  await expect(page.locator("#jobhunter-banner")).toContainText("enter the From and To dates");
  expect(await submitted(page)).toBe(false);
});

test("Workday Work Experience: keeps entries the resume parser already made and adds only the missing jobs", async ({ page }) => {
  await page.setContent(WD_EXPERIENCE(true));
  await fill(page, { applicant: { ...ME, experience: JOBS } });
  const entries = page.locator(".entry");
  await expect(entries).toHaveCount(3); // 1 already there (Buy with Prime) + 2 added
  expect(await val(page, "#d0")).toBe("From the resume parser"); // never overwritten
  const titles = await page.locator('[data-automation-id="jobTitle"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(titles).toEqual(["Senior UX Designer", JOBS[0].title, JOBS[2].title]);
});
