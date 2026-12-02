import { env } from "cloudflare:workers";
import { z } from "zod";
import { GRADES } from "../grading/rubric";
import { keys } from "./r2";

/** Job states from design section 5. */
export const JOB_STATES = [
	"uploading",
	"checking",
	"queued",
	"sending",
	"watching",
	"scoring",
	"done",
	"ungradable",
	"rejected",
	"failed",
] as const;

export type JobState = (typeof JOB_STATES)[number];

export const VIDEO_TYPES = ["video/mp4", "video/quicktime"] as const;

/** Where a failed job stopped. Shown as the red step on the result page. */
export const FAIL_STAGES = [
	"checking",
	"queued",
	"sending",
	"watching",
	"scoring",
] as const;
export type FailStage = (typeof FAIL_STAGES)[number];

const JobSchema = z.object({
	token: z.string(),
	state: z.enum(JOB_STATES),
	source: z.enum(["upload", "link"]),
	createdAt: z.string(),
	deleteAt: z.string(),
	fileName: z.string(),
	size: z.number().int().nonnegative(),
	contentType: z.enum(VIDEO_TYPES),
	uploadId: z.string().nullable(),
	durationSec: z.number().nonnegative().nullable(),
	error: z.object({ code: z.string(), message: z.string() }).nullable(),
	// Added in Group 3. Defaults keep older job files readable.
	queuePosition: z.number().int().positive().nullable().default(null),
	analysisStartedAt: z.string().nullable().default(null),
	grade: z.enum(GRADES).nullable().default(null),
	score: z.number().nullable().default(null),
	failedAt: z.enum(FAIL_STAGES).nullable().default(null),
});

export type Job = z.infer<typeof JobSchema>;

const KEEP_DAYS = 7;

export function newJob(
	fields: Pick<
		Job,
		"token" | "source" | "fileName" | "size" | "contentType" | "uploadId"
	>,
): Job {
	const now = new Date();
	const deleteAt = new Date(now.getTime() + KEEP_DAYS * 24 * 60 * 60 * 1000);
	return {
		...fields,
		state: "uploading",
		createdAt: now.toISOString(),
		deleteAt: deleteAt.toISOString(),
		durationSec: null,
		error: null,
		queuePosition: null,
		analysisStartedAt: null,
		grade: null,
		score: null,
		failedAt: null,
	};
}

export async function readJob(token: string): Promise<Job | null> {
	const obj = await env.BUCKET.get(keys.job(token));
	if (!obj) return null;
	const parsed = JobSchema.safeParse(await obj.json());
	return parsed.success ? parsed.data : null;
}

export async function writeJob(job: Job): Promise<void> {
	await env.BUCKET.put(keys.job(job.token), JSON.stringify(job), {
		httpMetadata: { contentType: "application/json" },
	});
}

/** Reads, changes and writes job.json. Returns null when the job is gone. */
export async function updateJob(
	token: string,
	patch: Partial<Omit<Job, "token">>,
): Promise<Job | null> {
	const job = await readJob(token);
	if (!job) return null;
	const next = { ...job, ...patch };
	await writeJob(next);
	return next;
}

/** What the browser may see. No upload id. */
export function publicJob(job: Job) {
	return {
		state: job.state,
		source: job.source,
		fileName: job.fileName,
		size: job.size,
		durationSec: job.durationSec,
		createdAt: job.createdAt,
		deleteAt: job.deleteAt,
		error: job.error,
		queuePosition: job.queuePosition,
		analysisStartedAt: job.analysisStartedAt,
		grade: job.grade,
		score: job.score,
		failedAt: job.failedAt,
	};
}

export type PublicJob = ReturnType<typeof publicJob>;
