import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/* A pretend camera, voice and hearing. `heard("...")` is what the browser would have picked up. */
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
const SHOTS = process.env.PRACTICE_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const db = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
let id = "";
test.beforeAll(async ({ request }) => {
  await request.get("/api/health");
  id = (await (await request.post("/api/jobs", { data: { title: "Senior Product Designer", companyName: "Willow Mock Co", location: "Remote - US", description: "Lead our design system in Figma with engineers. Accessibility and enterprise SaaS experience. ".repeat(4) } })).json()).id;
});
test.afterAll(async () => { await db.job.deleteMany({ where: { companyName: "Willow Mock Co" } }); await db.$disconnect(); });

interface Fake { ears: { emit: (text: string, final: boolean) => void; fail: () => void } | null; spoke: string[]; talking: boolean; overlap: boolean }
const setUp = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as Record<string, unknown> & { fake: Fake };
  w.fake = { ears: null, spoke: [], talking: false, overlap: false };
  class R {
    onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onerror: ((e: unknown) => void) | null = null;
    start() {
      if (w.fake.talking) w.fake.overlap = true; // it would hear Bounce
      w.fake.ears = {
        emit: (transcript, isFinal) => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal })] }),
        fail: () => { this.onerror?.({ error: "network" }); this.onend?.(); },
      };
    }
    stop() { w.fake.ears = null; setTimeout(() => this.onend?.(), 20); }
    abort() { w.fake.ears = null; }
  }
  w.SpeechRecognition = R; w.webkitSpeechRecognition = R;
  Object.defineProperty(window, "speechSynthesis", { value: {
    speaking: false, pending: false, getVoices: () => [], cancel: () => { w.fake.talking = false; },
    speak(u: SpeechSynthesisUtterance) { if (!u.text) return; w.fake.spoke.push(u.text); w.fake.talking = true; this.speaking = true; u.onstart?.({} as never); setTimeout(() => { this.speaking = false; w.fake.talking = false; u.onend?.({} as never); }, 60); },
  } });
});
const fake = (page: Page) => page.evaluate(() => { const f = (window as unknown as { fake: Fake }).fake; return { hearing: Boolean(f.ears), spoke: f.spoke, overlap: f.overlap }; });
const heard = async (page: Page, text: string, final = true) => {
  await expect.poll(async () => (await fake(page)).hearing).toBe(true);
  await page.evaluate(([t, f]) => (window as unknown as { fake: Fake }).fake.ears!.emit(t as string, f as boolean), [text, final]);
};
const start = async (page: Page, choose?: string) => {
  await page.goto(`/jobs/${id}/practice`);
  if (choose) await page.getByText(choose, { exact: true }).click();
  await page.getByRole("button", { name: "Start interview" }).click();
};
const LINE = "mock-line";
const LONG = "I called every person on the list and I wrote down what each one needed from us. ".repeat(4);

test("a whole interview by voice: it listens, waits, asks more, and ends with pointers", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setUp(page);
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(r.url()); });
  await page.goto(`/jobs/${id}/practice`);
  await shot(page, "m1-setup");
  await page.getByRole("button", { name: "Start interview" }).click();
  await expect(page.getByTestId(LINE)).toContainText("Are you ready to start?");
  await heard(page, "yes I am"); // no button needed
  await expect(page.getByTestId(LINE)).toContainText("tell me a little about yourself");
  await heard(page, LONG);
  await shot(page, "m2-listening");

  // A pause gets a gentle notice. Talking again keeps the turn; silence ends it.
  await expect(page.getByTestId("mock-status")).toContainText("Keep talking if you're not", { timeout: 6000 });
  await heard(page, "and one more thing", false);
  await expect(page.getByTestId("mock-status")).toContainText("Listening");
  await expect(page.getByText("Question 2 of 5")).toBeVisible({ timeout: 12_000 });

  // "I'm done" keeps words the browser hadn't settled on, and a follow-up comes back.
  await heard(page, LONG);
  await heard(page, "half heard words", false);
  await page.getByRole("button", { name: "I'm done" }).click();
  await expect(page.getByTestId(LINE)).toContainText("How did it turn out?");
  await expect(page.getByText("Question 2 of 5")).toBeVisible();
  await heard(page, "In the end it worked and I learned a lot.");
  await page.getByRole("button", { name: "I'm done" }).click();

  // Muting really stops the hearing, and silence doesn't end the turn.
  await expect(page.getByText("Question 3 of 5")).toBeVisible();
  await heard(page, "I started");
  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect.poll(async () => (await fake(page)).hearing).toBe(false);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("mock-status")).toContainText("Unmute");
  await page.getByRole("button", { name: "Unmute" }).click();
  await heard(page, "and then I finished");
  // Say it again: Bounce repeats and then listens again.
  const before = (await fake(page)).spoke.length;
  await page.getByRole("button", { name: "Say it again" }).click();
  await expect.poll(async () => (await fake(page)).spoke.length).toBe(before + 1);
  await heard(page, "the work");
  await page.getByRole("button", { name: "I'm done" }).click();
  await expect(page.getByTestId(LINE)).toContainText("tell me more");
  await heard(page, "Sure.");
  await page.getByRole("button", { name: "I'm done" }).click();

  await expect(page.getByText("Question 4 of 5")).toBeVisible();
  await expect.poll(async () => (await fake(page)).hearing).toBe(true);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId(LINE)).toContainText("what questions do you have for me");
  await heard(page, "What does a good first month look like?");
  await page.getByRole("button", { name: "I'm done" }).click();

  const review = page.getByTestId("mock-review");
  await expect(review).toContainText("You answered 3 questions");
  await expect(review).toContainText("and one more thing");
  await expect(review).toContainText("half heard words");
  await expect(review).toContainText("I started and then I finished the work");
  await expect(page.getByTestId("mock-take")).toBeVisible();
  await expect(page.locator("nav").first()).not.toHaveAttribute("inert", "");
  await shot(page, "m3-review");
  expect((await fake(page)).overlap).toBe(false); // never listened while Bounce was talking
  expect(posts).toEqual([]);
  await page.getByRole("button", { name: "Practice again" }).click();
  await expect(page.getByRole("button", { name: "Start interview" })).toBeVisible();
});

test("if hearing breaks, a text box takes over and keeps the words so far", async ({ page }) => {
  await setUp(page);
  await start(page);
  await page.getByRole("button", { name: "I'm ready" }).click();
  await expect(page.getByTestId(LINE)).toContainText("about yourself");
  await heard(page, "I make things");
  await page.evaluate(() => (window as unknown as { fake: Fake }).fake.ears!.fail());
  await expect(page.getByLabel("Your answer")).toHaveValue("I make things");
  await expect(page.getByTestId("mock-status")).toContainText("please type");
  await page.getByRole("button", { name: "End interview" }).click();
  await expect(page.getByTestId("mock-review")).toContainText("that's okay");
});

test("typing only, on a phone, and it stops kindly if someone is not okay", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setUp(page);
  await start(page, "Just type");
  await page.getByRole("button", { name: "I'm ready" }).click();
  const box = page.getByLabel("Your answer");
  await box.fill("I design tools for nurses.");
  await expect(page.getByRole("button", { name: "I'm done" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, "m4-phone");
  await page.getByRole("button", { name: "I'm done" }).click();
  await expect(page.getByText("Question 2 of 5")).toBeVisible();
  await box.fill("Honestly I want to end my life.");
  await page.getByRole("button", { name: "I'm done" }).click();
  await expect(page.getByRole("link", { name: "988" })).toBeVisible();
});
