import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "cook-mode",
    root: import.meta.dirname,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
