import { env } from "cloudflare:workers";
import { getConfig } from "./env";
import { fileVerdict } from "./file-rules";
import { updateJob } from "./jobs";
import { limiter } from "./limiter";
import { log, tokenPrefix } from "./log";
import { inspectMp4, type RangeReader } from "./mp4";
import { keys } from "./r2";

export type CheckResult = { ok: true; durationSec: number } | { ok: false };

function r2Reader(key: string, size: number): RangeReader {
	return {
		size,
		read: async (offset, length) => {
			const obj = await env.BUCKET.get(key, { range: { offset, length } });
			if (!obj) throw new Error("Video is missing from R2");
			return new Uint8Array(await obj.arrayBuffer());
		},
	};
}

/**
 * The check-file Workflow step: header, size, length and tracks, before any AI call (R3.10).
 * A rejected file is deleted (R3.11).
 */
export async function checkFile(token: string): Promise<CheckResult> {
	const cfg = getConfig();
	const key = keys.video(token);
	const head = await env.BUCKET.head(key);
	if (!head) {
		await updateJob(token, {
			state: "rejected",
			error: {
				code: "missing",
				message: "The upload did not arrive. Please upload it again.",
			},
		});
		await limiter(env).giveBack(token);
		return { ok: false };
	}

	const info = await inspectMp4(r2Reader(key, head.size));
	const verdict = fileVerdict(info, head.size, {
		maxFileMb: cfg.MAX_FILE_MB,
		minMinutes: cfg.MIN_MINUTES,
		maxMinutes: cfg.MAX_MINUTES,
	});

	if (!verdict.ok) {
		await env.BUCKET.delete(key);
		// A rejected file never reaches the AI, so it does not use up the limits (R4.6).
		await limiter(env).giveBack(token);
		await updateJob(token, {
			state: "rejected",
			error: { code: verdict.code, message: verdict.message },
		});
		log.info("file_rejected", {
			tokenPrefix: tokenPrefix(token),
			code: verdict.code,
		});
		return { ok: false };
	}

	await updateJob(token, {
		state: "queued",
		size: head.size,
		contentType: verdict.mimeType,
		durationSec: verdict.durationSec,
	});
	log.info("file_checked", {
		tokenPrefix: tokenPrefix(token),
		sizeBytes: head.size,
		durationSec: verdict.durationSec,
	});
	return { ok: true, durationSec: verdict.durationSec };
}
