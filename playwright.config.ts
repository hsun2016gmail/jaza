import { defineConfig } from "@playwright/test";

// يحتاج Supabase المحلي شغالاً: انظر tests/stack/README.md
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:3100", locale: "ar-SA", timezoneId: "Asia/Riyadh" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: "npm run start -- -p 3100",
    url: "http://localhost:3100/login",
    env: {
      SUPABASE_URL: "http://localhost:54321",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local",
    },
  },
});
