import { createServerFn } from "@tanstack/react-start";
import type { Limits } from "#/lib/upload-client";
import { getConfig } from "./env";

/** The file limits the browser checks before upload. Read from env, so they never drift from the server. */
export const getLimits = createServerFn({ method: "GET" }).handler(
	async (): Promise<Limits> => {
		const cfg = getConfig();
		return {
			maxFileMb: cfg.MAX_FILE_MB,
			minMinutes: cfg.MIN_MINUTES,
			maxMinutes: cfg.MAX_MINUTES,
		};
	},
);
