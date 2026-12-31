import { defineConfig } from "@playwright/test";

// يحتاج Supabase المحلي شغالاً: انظر tests/stack/README.md
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 15_000,
  use: { actionTimeout: 4_000, baseURL: "http://localhost:3100", locale: "ar-SA", timezoneId: "Asia/Riyadh", serviceWorkers: "block" },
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
      SUPABASE_SECRET_KEY: "sb_secret_local",
      // البوابة المحلية ترد بقراءة ثابتة بدل Claude
      ANTHROPIC_API_KEY: "local",
      ANTHROPIC_BASE_URL: "http://localhost:54321",
      // البريد المحلي يفشل عمداً مع أي عنوان فيه nomail
      EMAIL_API: "http://localhost:54321",
      RESEND_API_KEY: "local",
      EMAIL_FROM: "JAZA <no-reply@example.com>",
      URL: "http://localhost:3100",
      WHATSAPP_API: "http://localhost:54321/graph",
      WHATSAPP_TOKEN: "local",
      WHATSAPP_APP_SECRET: "local-secret",
      WHATSAPP_VERIFY_TOKEN: "local-verify",
    },
  },
});
