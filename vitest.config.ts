import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "apps/web/vitest.config.ts",
      "apps/email-service/vitest.config.ts",
      "apps/events-service/vitest.config.ts",
      "apps/image-service/vitest.config.ts",
      "apps/mcp-service/vitest.config.ts",
      "packages/cook-mode/vitest.config.ts",
    ],
  },
});
