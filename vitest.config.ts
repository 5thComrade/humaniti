import { defineConfig } from "vitest/config";

// Own config, so tests skip the Cloudflare and TanStack plugins. Tests cover pure code only.
export default defineConfig({
	test: {
		include: ["tests/**/*.test.ts"],
		environment: "node",
		passWithNoTests: true,
	},
});
