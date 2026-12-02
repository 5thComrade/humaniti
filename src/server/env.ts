import { env } from "cloudflare:workers";
import { z } from "zod";

const whole = (fallback: number) =>
	z.coerce.number().int().positive().default(fallback);

const ConfigSchema = z.object({
	MAX_FILE_MB: whole(500),
	MAX_MINUTES: whole(90),
	MIN_MINUTES: whole(2),
	PER_IP_PER_HOUR: whole(5),
	DAILY_JOBS: whole(30),
	MAX_RUNNING: whole(3),
	MAX_QUEUE: whole(10),
	MAX_QUEUE_WAIT_MIN: whole(30),
	VIDEO_URL_TTL_SEC: whole(900),
	GEMINI_MODEL: z.string().min(1).default("gemini-3.8-flash"),
	GEMINI_FPS: z.coerce.number().gt(0).max(24).default(0.2),
	R2_ACCOUNT_ID: z.string().min(1),
	R2_BUCKET_NAME: z.string().min(1),
	GEMINI_API_KEY: z.string().min(1),
	R2_ACCESS_KEY_ID: z.string().min(1),
	R2_SECRET_ACCESS_KEY: z.string().min(1),
	IP_HASH_SALT: z.string().min(16),
});

export type Config = z.infer<typeof ConfigSchema>;

let cached: Config | undefined;

/**
 * Reads and checks env vars and secrets once.
 * The error names the bad keys only. It never holds a value.
 */
export function getConfig(): Config {
	if (cached) return cached;
	const parsed = ConfigSchema.safeParse(env);
	if (!parsed.success) {
		const keys = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))];
		throw new Error(`Bad or missing config: ${keys.join(", ")}`);
	}
	cached = parsed.data;
	return cached;
}
