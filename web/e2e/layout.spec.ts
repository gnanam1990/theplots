import { expect, test, type Locator, type Page } from "@playwright/test";
import { openGrounds } from "./support";

// Layout and state checks for the page and every example answer, on both projects
// (1280 x 800 desktop and a 375 x 812 phone).
const EXAMPLES = ["How did LUNA die?", "What was FTT's last post?", "Show me the graves from 2022", "Chart the graves from 2022", "Bury $FOO"];

async function expectNoSidewaysScroll(page: Page) {
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

/** Waits until the program has played in completely and the blocks have finished entering. */
async function settled(page: Page) {
  await expect(page.getByTestId("ask-plate")).toBeVisible();
  await expect(page.locator(".ask-answer")).toHaveAttribute("aria-busy", "false");
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
}

async function askExample(page: Page, question: string) {
  await page.getByRole("button", { name: question, exact: true }).click();
  await settled(page);
}

/** Boxes grouped into rows by their top edge. */
async function rows(items: Locator) {
  const boxes = (await items.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) as DOMRect[];
  const byTop = new Map<number, DOMRect[]>();
  for (const box of boxes) {
    const key = [...byTop.keys()].find((top) => Math.abs(top - box.top) <= 1) ?? box.top;
    byTop.set(key, [...(byTop.get(key) ?? []), box]);
  }
  return [...byTop.values()];
}

test.beforeEach(async ({ page }, testInfo) => {
  await openGrounds(page, testInfo);
});

test("the empty Ask says what it can answer, and the page never scrolls sideways", async ({ page }) => {
  await expect(page.getByTestId("ask-empty")).toContainText("Ask how a coin died");
  await expectNoSidewaysScroll(page);
  for (const question of EXAMPLES) {
    await askExample(page, question);
    await expectNoSidewaysScroll(page);
  }
});

test("every example answers with the verdict above the fold, a status word and the Replay badge", async ({ page }) => {
  const height = page.viewportSize()!.height;
  for (const question of EXAMPLES) {
    await page.locator("#ask").evaluate((section) => section.scrollIntoView({ block: "start" }));
    await askExample(page, question);
    await page.locator("#ask").evaluate((section) => section.scrollIntoView({ block: "start" }));
    const verdict = await page.getByTestId("ask-plate").getByRole("heading", { level: 3 }).boundingBox();
    expect(verdict, question).not.toBeNull();
    expect(verdict!.y + verdict!.height, question).toBeLessThanOrEqual(height);
    const status = page.getByTestId("ask-status");
    await expect(status).toHaveText(/\w+/);
    await expect(status.locator("svg")).toHaveCount(1);
    const badge = page.getByTestId("ask-mode");
    await expect(badge).toBeVisible();
    await expect(badge).toContainText("Replay");
    await expect(badge).toContainText("code-built screen");
  }
});

test("stat plaques in a row, and blocks in a row, share one height", async ({ page }) => {
  for (const question of ["How did LUNA die?", "Chart the graves from 2022", "What was FTT's last post?"]) {
    await askExample(page, question);
    for (const selector of ['[data-testid="ask-stats"] > .ask-stat', ".ask-blocks > .ask-slot"]) {
      for (const row of await rows(page.locator(selector))) {
        const heights = row.map((box) => box.height);
        expect(Math.max(...heights) - Math.min(...heights), `${question} ${selector}`).toBeLessThanOrEqual(1);
      }
    }
  }
  // Every plaque value fits without being cut off with an ellipsis.
  await askExample(page, "Show me the graves from 2022");
  const clipped = await page.locator('[data-testid="ask-stats"] dd').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
  expect(clipped).toEqual([]);
    // On a desktop the three plaques sit in one row; on the phone two share a row.
  await askExample(page, "How did LUNA die?");
  const statRows = await rows(page.locator('[data-testid="ask-stats"] > .ask-stat'));
  expect(statRows.length).toBe(page.viewportSize()!.width >= 640 ? 1 : 2);
});

test("on a wide screen the stone sits beside its obituary and the index beside its chart", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 900, "phones stack the blocks");
  await askExample(page, "How did LUNA die?");
  expect(await rows(page.locator(".ask-blocks > .ask-slot"))).toHaveLength(1);
  await askExample(page, "Chart the graves from 2022");
  expect(await rows(page.locator(".ask-blocks > .ask-slot"))).toHaveLength(1);
});

test("a refused question says so with an icon and a word, and shows no stone facts", async ({ page }) => {
  await page.getByRole("textbox", { name: "Ask the grounds a question" }).fill("Should I buy LUNA now?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await settled(page);
  await expect(page.getByTestId("ask-status")).toHaveText("Refused");
  await expect(page.getByTestId("notice-no_advice")).toContainText("Refused.");
  await expect(page.getByTestId("ask-stats")).toHaveCount(0);
});

test("a chart of one open stone runs the whole track instead of a short mark", async ({ page }) => {
  await page.getByRole("textbox", { name: "Ask the grounds a question" }).fill("Chart THE DRIVE");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await settled(page);
  const track = await page.locator(".ask-chart-track").first().boundingBox();
  const bar = await page.locator(".ask-chart-bar.open").first().boundingBox();
  expect(bar!.width).toBeGreaterThan(track!.width * 0.95);
});

test("a slow answer shows a skeleton; a failed one keeps the last answer and offers Retry", async ({ page }) => {
  await askExample(page, "How did LUNA die?");
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/ask", async (route) => {
    await held;
    await route.fallback();
  });
  await page.getByRole("button", { name: "What was FTT's last post?", exact: true }).click();
  await expect(page.getByTestId("ask-skeleton")).toBeVisible();
  await expect(page.locator(".ask-answer")).toHaveAttribute("aria-busy", "true");
  release();
  await expect(page.getByTestId("last-post-ftt")).toBeVisible();
  await page.unroute("**/ask");

  await page.route("**/ask", (route) => route.fulfill({ status: 500, json: { error: "the grounds could not answer" } }));
  await page.getByRole("button", { name: "Show me the graves from 2022", exact: true }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Not answered.");
  await expect(page.getByTestId("last-post-ftt")).toBeVisible();
  await page.unroute("**/ask");
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("plots-index")).toContainText("3 stones");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("touch targets on the phone are at least 44 px", async ({ page }) => {
  test.skip(page.viewportSize()!.width > 400, "phone only");
  await askExample(page, "How did LUNA die?");
  const targets = page.locator(".ask-chip, .ask-bar .btn, .ask-action, .ask-source-code summary, .topnav a");
  for (const box of (await targets.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) as DOMRect[]) {
    if (box.width === 0) continue;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});
