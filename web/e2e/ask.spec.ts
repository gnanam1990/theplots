import { expect, test, type Page } from "@playwright/test";

async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Ask the grounds a question" }).fill(question);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  // The page must not load OpenUI devtools or any other script from a CDN.
  await page.route(/cdn|unpkg|jsdelivr/, (route) => route.abort());
  await page.goto("/");
});

test("How did LUNA die? builds a tombstone and an obituary from the curated stone", async ({ page }) => {
  await ask(page, "How did LUNA die?");
  await expect(page.getByTestId("ask-mode")).toContainText("Replay");
  // The program carries a heading key; the host writes the words.
  await expect(page.getByRole("heading", { name: "How LUNA was buried" })).toBeVisible();
  await expect(page.getByTestId("tombstone-luna")).toBeVisible();
  const obituary = page.getByTestId("obituary-luna");
  await expect(obituary).toContainText("Lived about 3 years, 2019 to 2022.");
  await expect(obituary).toContainText("“It was supposed to be stable.”");
  await expect(obituary).toContainText("Plot 5 of 10");
});

test("its only action scrolls to the stone already carved on the page", async ({ page }) => {
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() !== "GET") posts += 1;
  });
  await ask(page, "How did LUNA die?");
  await expect(page.getByTestId("obituary-luna")).toBeVisible();
  const before = posts;
  await page.getByRole("button", { name: "Find it in the grounds" }).click();
  await expect(page.locator("#plot-luna")).toBeFocused();
  await expect(page.locator("#plot-luna")).toBeInViewport();
  expect(posts).toBe(before);
});

test("a different question gets a different screen: the graves of a year", async ({ page }) => {
  await page.getByRole("button", { name: "Show me the graves from 2022" }).click();
  const index = page.getByTestId("plots-index");
  await expect(index).toContainText("3 stones");
  await expect(index.getByRole("link")).toHaveText(["LUNA", "CELSIUS", "FTT"]);
});

test("What was FTT's last post? quotes the last words carved on its stone, with a link to the plot", async ({ page }) => {
  await page.getByRole("button", { name: "What was FTT's last post?" }).click();
  await expect(page.getByRole("heading", { name: "The last words on the FTT stone" })).toBeVisible();
  const last = page.getByTestId("last-post-ftt");
  await expect(last).toContainText("“The books were fiction.”");
  await expect(last).toContainText("No post from the project itself is on file");
  await expect(last.getByRole("link", { name: "Read it on plot 7" })).toHaveAttribute("href", "#plot-ftt");
});

test("a chart question draws how long each stone stood, from the carved years", async ({ page }) => {
  await page.getByRole("button", { name: "Chart the graves from 2022" }).click();
  const chart = page.getByTestId("collapse-chart");
  await expect(chart.getByRole("img")).toHaveAttribute("aria-label", /LUNA 2019 to 2022, CELSIUS 2017 to 2022, FTT 2019 to 2022/);
  await expect(chart.getByRole("listitem")).toHaveText(["LUNA: about 3 years, 2019 to 2022", "CELSIUS: about 5 years, 2017 to 2022", "FTT: about 3 years, 2019 to 2022"]);
  await expect(chart).toContainText("No prices");
  await expect(page.getByTestId("plots-index")).toContainText("3 stones");
});

test("guardrails answer with the host's own notice", async ({ page }) => {
  await ask(page, "What was the last tweet?");
  await expect(page.getByTestId("notice-no_record")).toBeVisible();
  await page.getByRole("button", { name: "Bury $FOO" }).click();
  await expect(page.getByTestId("notice-not_buried")).toBeVisible();
  await ask(page, "Should I buy LUNA now?");
  await expect(page.getByTestId("notice-no_advice")).toContainText("No prices, predictions or trading advice");
  await ask(page, "Who ran FTT?");
  await expect(page.getByTestId("notice-no_people")).toBeVisible();
});

test("the original grounds still render all ten plots", async ({ page }) => {
  await expect(page.locator("#count")).toHaveText("10 plots occupied");
  await expect(page.locator("#plot-mt-gox")).toHaveCount(1);
});
