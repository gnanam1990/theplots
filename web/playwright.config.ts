import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets parallel local runs pick a free port; CI keeps the default.
const PORT = Number(process.env.E2E_PORT ?? 3123);

// Runs against the real server in replay mode (no key). Build first: npm run build.
// Two projects, so every test runs on a desktop screen and on a 375 px phone.
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  // The first question loads the Ask modules on the server; give a busy machine room for it.
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: "node server.js",
    cwd: "..",
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    // Replay only: an inherited live configuration must never make the e2e call a paid model.
    // TRUST_PROXY lets each test ask as its own client (e2e/support.ts), so the suite stays
    // under the per-client limit of 20 questions a minute.
    env: { PORT: String(PORT), GENERATION_MODE: "replay", THESYS_API_KEY: "", MODEL_NAME: "", MODEL_BASE_URL: "", TRUST_PROXY: "1" },
  },
});
