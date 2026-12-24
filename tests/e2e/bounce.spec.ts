import { expect, test } from "@playwright/test";

const SHOTS = process.env.BOUNCE_SHOTS;

test("chat and canvas show side by side, and the page comes back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jobs");
  await page.getByTestId("bounce-open").click();
  await expect(page.getByLabel("Ask Bounce")).toBeFocused();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-chat.png` });
  await page.getByRole("button", { name: "Show my best matches" }).click();
  await expect(page.getByText("Thinking…")).toBeVisible();

  const canvas = page.getByTestId("bounce-canvas");
  await expect(canvas.getByRole("heading", { name: "Best matches" })).toBeVisible();
  await expect(page.getByLabel("Chat with Bounce")).toBeVisible();
  const chatBox = (await page.getByLabel("Chat with Bounce").boundingBox())!;
  const canvasBox = (await canvas.boundingBox())!;
  expect(chatBox.x + chatBox.width).toBeLessThanOrEqual(canvasBox.x + 1);
  await expect(canvas.getByText("Sample", { exact: true })).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-canvas.png` });

  await canvas.getByRole("button", { name: /Maple Street/ }).click();
  await expect(canvas.getByText("Worth checking first")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-job.png` });

  // The menu still works, and going to a page puts the canvas away.
  await page.getByRole("link", { name: "Companies", exact: true }).click();
  await expect(canvas).toBeHidden();
  await expect(page.getByLabel("Chat with Bounce")).toBeVisible();
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await page.getByLabel("Ask Bounce").press("Escape");
  await expect(page.getByTestId("bounce-open")).toBeFocused();
});

test("it says so when it can't answer, and Enter sends", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("bounce-open").click();
  await page.getByLabel("Ask Bounce").fill("Will I get the job?");
  await page.getByLabel("Ask Bounce").press("Enter");
  await expect(page.getByText(/This is only a sample/)).toBeVisible();
  await expect(page.getByTestId("bounce-canvas")).toBeHidden();
});

test("on a phone the chat and canvas take turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("bounce-open").click();
  await page.getByRole("button", { name: "What should I do today?" }).click();
  const card = page.getByRole("button", { name: /Your plan for today/ });
  await expect(card).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-phone-chat.png` });
  await card.click();
  await expect(page.getByTestId("bounce-canvas")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/5-phone-canvas.png` });
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(card).toBeVisible();
});
