import type { Page, TestInfo } from "@playwright/test";

/**
 * Opens the page the way every e2e test starts: no CDN scripts, and the Ask's questions sent
 * as one client per test. The server limits each client to 20 questions a minute; the whole
 * suite asks far more than that, so each test gets its own forwarded address (the e2e server
 * runs with TRUST_PROXY=1). Handlers a test adds later must call route.fallback() so the
 * address still applies.
 */
export async function openGrounds(page: Page, testInfo: TestInfo) {
  await page.route(/cdn|unpkg|jsdelivr/, (route) => route.abort());
  const client = clientAddress(`${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`);
  await page.route("**/ask", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": client } }));
  await page.goto("/");
}

/** A stable private address for a test, from a string hash. */
function clientAddress(seed: string) {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return `10.${(hash >>> 16) & 255}.${(hash >>> 8) & 255}.${hash & 255}`;
}
