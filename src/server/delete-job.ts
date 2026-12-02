import { env } from "cloudflare:workers";
import { getConfig } from "./env";
import { deleteFile, geminiFileId } from "./gemini";
import { readJob } from "./jobs";
import { limiter } from "./limiter";
import { log, tokenPrefix } from "./log";
import { abortMultipart, keys } from "./r2";

/**
 * Deletes a job now (R18.3, R18.4): stops its Workflow, deletes the Gemini file,
 * drops any unfinished upload, deletes the recording and the result, and frees its slot.
 * A stopped Workflow skips its own cleanup, so this does it. Each part is best effort.
 * Returns false when the job does not exist.
 */
export async function deleteJob(token: string): Promise<boolean> {
	const job = await readJob(token);
	if (!job) return false;
	const cfg = getConfig();

	const steps: [string, () => Promise<unknown>][] = [
		[
			"stop_workflow",
			async () => (await env.GRADE_WORKFLOW.get(token)).terminate(),
		],
		[
			"gemini_file",
			async () => deleteFile(cfg.GEMINI_API_KEY, await geminiFileId(token)),
		],
		[
			"abort_upload",
			async () =>
				job.uploadId
					? abortMultipart(cfg, keys.video(token), job.uploadId)
					: null,
		],
		[
			"r2_objects",
			() =>
				env.BUCKET.delete([
					keys.video(token),
					keys.result(token),
					keys.job(token),
				]),
		],
		["free_slot", () => limiter(env).release(token)],
	];

	for (const [name, run] of steps) {
		try {
			await run();
		} catch (err) {
			// A finished Workflow can't be stopped and a gone file can't be deleted: both are fine.
			log.warn("delete_step_skipped", {
				tokenPrefix: tokenPrefix(token),
				step: name,
				error: err instanceof Error ? err.name : "unknown",
			});
		}
	}
	// A late Workflow step may have written again while we deleted. Delete once more.
	await env.BUCKET.delete([
		keys.video(token),
		keys.result(token),
		keys.job(token),
	]);
	log.info("job_deleted", {
		tokenPrefix: tokenPrefix(token),
		state: job.state,
	});
	return true;
}
