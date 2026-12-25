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
  await expect(page.getByTestId("mock-status")).toContainText(/Moving on in [123]/);
  await heard(page, "and one more thing", false);
  await expect(page.getByTestId("mock-status")).toContainText("Listening");
  await expect(page.getByText("Question 2 of 6")).toBeVisible({ timeout: 12_000 });

  // "Next question" keeps words the browser hadn't settled on, and a follow-up comes back.
  await heard(page, LONG);
  await heard(page, "half heard words", false);
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByTestId(LINE)).toContainText("How did it turn out?");
  await expect(page.getByText("Question 2 of 6")).toBeVisible();
  await heard(page, "In the end it worked and I learned a lot.");
  await page.getByRole("button", { name: "Next question" }).click();

  // Muting really stops the hearing, and silence doesn't end the turn.
  await expect(page.getByText("Question 3 of 6")).toBeVisible();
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
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByTestId(LINE)).toContainText(/real example of that|ever happened to you/); // a "how do you" or "what would you do"
  await heard(page, "Sure.");
  await page.getByRole("button", { name: "Next question" }).click();

  await expect(page.getByText("Question 4 of 6")).toBeVisible();
  await expect.poll(async () => (await fake(page)).hearing).toBe(true);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId(LINE)).toHaveText(/^(Why|What)/); // a plain question, not a story
  await expect.poll(async () => (await fake(page)).hearing).toBe(true);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId(LINE)).toContainText("what questions do you have for me");
  await heard(page, "What does a good first month look like?");
  await page.getByRole("button", { name: "Finish", exact: true }).click();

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
  await expect(page.getByRole("button", { name: "Next question" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, "m4-phone");
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByText("Question 2 of 6")).toBeVisible();
  await box.fill("Honestly I want to end my life.");
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByRole("link", { name: "988" })).toBeVisible();
});

/** AI is off in tests, so this turns the page's switch on and answers for it. */
const pretendAi = async (page: Page, review: { status: number; body: unknown }, questions: { text: string; shows: string }[] = []) => {
  await page.route(/\/practice(\?|$)/, async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replaceAll('\\"ai\\":false', '\\"ai\\":true') });
  });
  await page.route("**/api/practice/questions", (r) => r.fulfill({ json: { questions } }));
  await page.route("**/api/practice/turn", (r) => r.fulfill({ json: { followUp: null, care: false } }));
  await page.route("**/api/practice/review", (r) => r.fulfill({ status: review.status, json: review.body }));
};
const twoAnswers = async (page: Page) => {
  await start(page, "Just type");
  await page.getByRole("button", { name: "I'm ready" }).click();
  for (const n of [2, 3]) {
    await page.getByLabel("Your answer").fill(LONG);
    await page.getByRole("button", { name: "Next question" }).click();
    await expect(page.getByText(`Question ${n} of 6`)).toBeVisible();
  }
  await page.getByRole("button", { name: "End interview" }).click();
};

test("the scorecard shows the score, story parts, people skills and a stronger way to say it", async ({ page }) => {
  await setUp(page);
  const note = { heard: "clear", note: "You said you called every person." };
  const parts = (names: string[]) => names.map((part, i) => ({ part, heard: ["clear", "partly", "missing", "clear"][i] }));
  await pretendAi(page, { status: 200, body: { care: false, score: 6, worked: "You called everyone.", fix: "Say how it ended.", practiceNext: "The second one.", tone: "Sure and plain.", people: { ownership: note, others: note, poise: { heard: "missing", note: "Share a hard moment." } }, answers: [
    { score: 5, parts: parts(["What you do", "A real example", "Why this job"]), shows: "Who you are", note: "Add why.", better: [] },
    { score: 6, parts: parts(["What was going on", "Your goal", "What you did", "How it ended"]), shows: "Patience", note: "Add the task.", better: [{ part: "What you did", line: "I called [how many] people." }] }] } });
  await twoAnswers(page);
  await expect(page.getByTestId("mock-score")).toContainText("6 out of 10");
  const review = page.getByTestId("mock-review");
  await expect(review).toContainText("Didn't come up");
  await expect(review).toContainText("How you said it");
  await expect(page.getByText("I called [how many] people.")).toBeHidden();
  await page.getByText("A stronger way to say it").click();
  await expect(page.getByText("I called [how many] people.")).toBeVisible();
  await expect(page.getByTestId("work-on")).toContainText("clear in 0 of 1");
  await expect(review).toContainText("What they were listening for: Patience");
  await shot(page, "m5-score");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, "m6-score-phone");
});

test("when the AI limit is reached, the free check still shows", async ({ page }) => {
  await setUp(page);
  await pretendAi(page, { status: 400, body: { error: "The AI features have reached this month's shared limit." } });
  await twoAnswers(page);
  const review = page.getByTestId("mock-review");
  await expect(review).toContainText("shared limit");
  await expect(review).toContainText("There's no number"); // the free check
  await expect(review).toContainText("How you said it");
});

test("Bounce asks questions written for this job, and never an unfair one", async ({ page }) => {
  await setUp(page);
  await pretendAi(page, { status: 400, body: { error: "off" } }, [
    { text: "Tell me about a time your kids got in the way of work.", shows: "Not fair" },
    { text: "What would you do if a team copied your button and changed it?", shows: "Winning people over" },
    { text: "Tell me about a time a Figma file and the code didn't match.", shows: "Care with details" },
  ]);
  await twoAnswers(page);
  const review = page.getByTestId("mock-review");
  await expect(review).toContainText("a Figma file and the code didn't match");
  await expect(review).not.toContainText("your kids");
});

test("a big company shows what guides say it listens for, and others show nothing", async ({ page, request }) => {
  await page.goto(`/jobs/${id}/practice`);
  await expect(page.getByRole("button", { name: "Start interview" })).toBeVisible();
  await expect(page.getByTestId("listens")).toHaveCount(0);
  const job = await (await request.post("/api/jobs", { data: { title: "Barista Mock Test", companyName: "Starbucks", location: "Austin, TX", description: "Make drinks and care for customers on busy mornings. ".repeat(6) } })).json();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/jobs/${job.id}/practice`);
    await expect(page.getByTestId("listens")).toContainText("calming an upset customer");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(page, "m7-listens");
  } finally { await db.job.delete({ where: { id: job.id } }); }
});

/** A voice that takes a few seconds and says which word it's on, like a real one. */
const slowVoice = (page: Page) => page.addInitScript(() => {
  const s = window.speechSynthesis as unknown as { speaking: boolean; speak: (u: SpeechSynthesisUtterance) => void };
  s.speak = function (u) {
    if (!u.text) return;
    this.speaking = true;
    u.onstart?.({} as never);
    const words = [...u.text.matchAll(/\S+/g)].slice(0, 12);
    words.forEach((m, i) => setTimeout(() => u.onboundary?.({ name: "word", charIndex: m.index } as never), i * 250));
    setTimeout(() => { this.speaking = false; u.onend?.({} as never); }, words.length * 250);
  };
});
/** Every different mouth seen over a moment. */
const mouths = (page: Page) => page.evaluate(async () => {
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) { seen.add(document.querySelector<SVGGElement>(".bc-mouth")?.style.transform ?? ""); await new Promise((r) => setTimeout(r, 60)); }
  return seen.size;
});

test("Bounce's mouth follows the words, and it nods when it hears you", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setUp(page);
  await slowVoice(page);
  await start(page);
  const bounce = page.getByTestId("bounce-character");
  await expect(bounce).toHaveAttribute("data-mood", "talking");
  expect(await mouths(page)).toBeGreaterThan(2);
  await shot(page, "b1-talking");
  await expect(bounce).toHaveAttribute("data-mood", "listening");
  const nodding = () => page.evaluate(() => document.querySelector(".bc-nod")!.getAnimations().length);
  await page.waitForTimeout(2800);
  expect(await nodding()).toBe(0); // quiet, so no nod
  await heard(page, "well I", false);
  await expect.poll(nodding).toBe(1);
  await shot(page, "b2-listening");
});

test("Bounce stays still for people who turn motion off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setUp(page);
  await slowVoice(page);
  await start(page);
  await expect(page.getByTestId("bounce-character")).toHaveAttribute("data-mood", "talking");
  expect(await mouths(page)).toBe(1);
  expect(await page.evaluate(() => document.querySelector("[data-testid=bounce-character]")!.getAnimations({ subtree: true }).length)).toBe(0);
});
