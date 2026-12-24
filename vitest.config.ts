import { configDefaults, defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
export default defineConfig({
  plugins: [svelte({ configFile: false })],
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: "suite",
          include: ["**/*.test.ts"],
          exclude: [...configDefaults.exclude, "web/build.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "distribution",
          include: ["web/build.test.ts"],
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
