import {
	env,
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { aiJsonSchema } from "../grading/ai-schema";
import { buildPrompt, PROMPT_VERSION } from "../grading/prompt";
import { buildResult } from "../grading/result";
import { sanitize } from "../grading/sanitize";
import { checkFile } from "./check-file";
import { downloadLink } from "./download";
import { getConfig } from "./env";
import {
	analyse,
	CHUNK_SIZE,
	deleteFile,
	GeminiError,
	geminiFileId,
	getFile,
	queryUpload,
	sendChunk,
	startUpload,
} from "./gemini";
import { type FailStage, readJob, updateJob } from "./jobs";
import { limiter } from "./limiter";
import { log, tokenPrefix } from "./log";
import { keys } from "./r2";
import { writeResult } from "./results";

export type GradePayload = {
	token: string;
	source: "upload" | "link";
	url?: string;
};

const QUEUE_POLL_SEC = 15;
const FILE_POLL_SEC = 10;
const FILE_MAX_POLLS = 90; // 15 minutes

const retry = (limit: number, delaySec = 10): WorkflowStepConfig => ({
	retries: { limit, delay: `${delaySec} seconds`, backoff: "exponential" },
});

/** Messages we wrote ourselves are safe to show. Anything else gets the plain one (R9.3). */
const SAFE = /^(The AI|Waited too long|We could not|The video)/;

/** Errors that cross a step come back as "NonRetryableError: ..." or "Error: ...". Drop that prefix. */
const plainMessage = (err: unknown) =>
	err instanceof Error ? err.message.replace(/^\w*Error:\s*/, "") : "";

const userMessage = (err: unknown) => {
	const message = plainMessage(err);
	return SAFE.test(message)
		? message
		: "Something went wrong during the analysis.";
};

/** Turns a Gemini error into one the Workflow will or will not retry. */
function rethrow(err: unknown): never {
	if (err instanceof GeminiError && !err.retry)
		throw new NonRetryableError(err.userMessage);
	if (err instanceof GeminiError) throw new Error(err.userMessage);
	throw err;
}

/** For read-only calls, such as the file check: every error is worth a retry. */
function rethrowRetryable(err: unknown): never {
	if (err instanceof GeminiError) throw new Error(err.userMessage);
	throw err;
}

/**
 * Checks, queues, sends to Gemini, grades and cleans up (design section 8).
 * The link download step is added in Group 5.
 */
export class GradeWorkflow extends WorkflowEntrypoint<Env, GradePayload> {
	async run(event: WorkflowEvent<GradePayload>, step: WorkflowStep) {
		const { token } = event.payload;
		let reachedGemini = false;
		// The step the job is in, so a failure is shown where it really happened.
		let stage: FailStage = "checking";
		try {
			// 1. Links only: stream the file into R2 first (R2.7, R2.9).
			const { url } = event.payload;
			if (event.payload.source === "link" && url) {
				const got = await step.do(
					"download",
					{ ...retry(2, 15), timeout: "30 minutes" },
					() => downloadLink(token, url),
				);
				if (!got.ok) return;
			}

			const check = await step.do("check-file", retry(2, 5), () =>
				checkFile(token),
			);
			if (!check.ok) return;

			// 3. Wait for a running slot, at most MAX_QUEUE_WAIT_MIN (R4.5 to R4.8).
			stage = "queued";
			for (let i = 0; ; i++) {
				const turn = await step.do(`acquire-${i}`, retry(3), async () => {
					const res = await limiter(env).acquire(token, Date.now());
					if (res.acquired) return { acquired: true, waitedMs: 0 };
					await updateJob(token, { queuePosition: res.position });
					// A plain copy: the RPC result itself is not serializable as a step result.
					return { acquired: false, waitedMs: res.waitedMs };
				});
				if (turn.acquired) break;
				if (turn.waitedMs > getConfig().MAX_QUEUE_WAIT_MIN * 60_000) {
					await step.do("queue-timeout", retry(3), async () => {
						await limiter(env).giveBack(token);
						await updateJob(token, {
							state: "failed",
							failedAt: "queued",
							queuePosition: null,
							error: {
								code: "queue_timeout",
								message: "Waited too long in line. Please try again.",
							},
						});
						return true;
					});
					return;
				}
				await step.sleep(`queue-wait-${i}`, `${QUEUE_POLL_SEC} seconds`);
			}
			reachedGemini = true;
			stage = "sending";

			// 4. Start the resumable upload under our own file id.
			const job = await step.do("read-job", retry(3), async () => {
				const j = await readJob(token);
				if (!j) throw new NonRetryableError("We could not find this job.");
				return {
					size: j.size,
					mimeType: j.contentType,
					durationSec: j.durationSec ?? 0,
				};
			});
			const { size, mimeType, durationSec } = job;
			const uploadUrl = await step.do("gemini-start", retry(3), async () => {
				const cfg = getConfig();
				await updateJob(token, {
					state: "sending",
					queuePosition: null,
					analysisStartedAt: new Date().toISOString(),
				});
				const fileId = await geminiFileId(token);
				await deleteFile(cfg.GEMINI_API_KEY, fileId).catch(rethrow);
				return startUpload(cfg.GEMINI_API_KEY, fileId, size, mimeType).catch(
					rethrow,
				);
			});

			// 5. One step per 8 MiB chunk, read from R2 by range (R5.2).
			const chunks = Math.ceil(size / CHUNK_SIZE);
			for (let i = 0; i < chunks; i++) {
				await step.do(`gemini-chunk-${i}`, retry(5), async () => {
					const start = i * CHUNK_SIZE;
					const end = Math.min(size, start + CHUNK_SIZE);
					const last = i === chunks - 1;
					// On a retry, ask Gemini what it has and resume from there.
					const status = await queryUpload(uploadUrl).catch(rethrow);
					if (status.final || status.received >= end) return true;
					const from = Math.max(start, status.received);
					const obj = await env.BUCKET.get(keys.video(token), {
						range: { offset: from, length: end - from },
					});
					if (!obj)
						throw new NonRetryableError(
							"We could not read the video from storage.",
						);
					await sendChunk(uploadUrl, from, await obj.arrayBuffer(), last).catch(
						rethrow,
					);
					return true;
				});
			}

			// 6. Wait until Gemini has processed the video.
			stage = "watching";
			const fileId = await geminiFileId(token);
			let fileUri: string | null = null;
			for (let i = 0; i < FILE_MAX_POLLS && !fileUri; i++) {
				const file = await step.do(`gemini-wait-${i}`, retry(3), async () => {
					if (i === 0) await updateJob(token, { state: "watching" });
					return getFile(getConfig().GEMINI_API_KEY, fileId).catch(
						rethrowRetryable,
					);
				});
				if (file.state === "FAILED")
					throw new Error("The AI could not read this video file.");
				if (file.state === "ACTIVE") fileUri = file.uri;
				else
					await step.sleep(
						`gemini-wait-sleep-${i}`,
						`${FILE_POLL_SEC} seconds`,
					);
			}
			if (!fileUri) throw new Error("The AI took too long to read this video.");

			// 7. One structured-output call. Retried only on 429 and 5xx.
			const uri = fileUri;
			const analysis = await step.do(
				"analyse",
				{ ...retry(3, 30), timeout: "15 minutes" },
				async () => {
					const cfg = getConfig();
					return analyse({
						apiKey: cfg.GEMINI_API_KEY,
						model: cfg.GEMINI_MODEL,
						fileUri: uri,
						mimeType,
						fps: cfg.GEMINI_FPS,
						systemText: buildPrompt(durationSec),
						schema: aiJsonSchema,
					}).catch(rethrow);
				},
			);

			// 8. Clean, grade in code, save (R5.6, R8).
			stage = "scoring";
			await step.do("grade-and-save", retry(2), async () => {
				await updateJob(token, { state: "scoring" });
				let clean: ReturnType<typeof sanitize>;
				try {
					clean = sanitize(analysis.text, durationSec);
				} catch {
					throw new NonRetryableError(
						"The AI answer was not valid. Please try again.",
					);
				}
				const result = buildResult(clean, {
					model: getConfig().GEMINI_MODEL,
					promptVersion: PROMPT_VERSION,
					tokens: analysis.tokens,
					at: new Date(),
				});
				await writeResult(token, result);
				await updateJob(token, {
					state: result.outcome === "graded" ? "done" : "ungradable",
					grade: result.grade,
					score: result.score,
				});
				log.info("job_graded", {
					tokenPrefix: tokenPrefix(token),
					outcome: result.outcome,
					inputTokens: analysis.tokens.input,
					outputTokens: analysis.tokens.output,
					thinkingTokens: analysis.tokens.thinking,
				});
				return true;
			});
		} catch (err) {
			log.error("workflow_failed", {
				tokenPrefix: tokenPrefix(token),
				stage,
				name: err instanceof Error ? err.name : "unknown",
				// Our own messages hold no secrets. Cut to keep log lines short.
				detail: plainMessage(err).slice(0, 200),
			});
			const message = userMessage(err);
			const failedAt = stage;
			await step.do("mark-failed", retry(3), async () => {
				await updateJob(token, {
					state: "failed",
					failedAt,
					queuePosition: null,
					error: { code: "analysis_failed", message },
				});
				return true;
			});
		} finally {
			// 9. Always free the slot or line place, and delete the Gemini file once one may exist (R5.8, R4.9).
			await step.do("cleanup", retry(3), async () => {
				if (reachedGemini) {
					await deleteFile(
						getConfig().GEMINI_API_KEY,
						await geminiFileId(token),
					).catch(rethrow);
				}
				await limiter(env).release(token);
				return true;
			});
		}
	}
}
