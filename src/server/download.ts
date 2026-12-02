import { env } from "cloudflare:workers";
import { getConfig } from "./env";
import { updateJob } from "./jobs";
import { limiter } from "./limiter";
import { guardedFetch, LinkError } from "./link-guard";
import { log, tokenPrefix } from "./log";
import { parseFtyp } from "./mp4";
import { keys, PART_SIZE } from "./r2";

export type DownloadResult = { ok: true } | { ok: false };

const PAGE_TYPES = /^(text\/html|application\/xhtml)/i;
const FILE_TYPES = /^(video\/|application\/octet-stream|binary\/octet-stream)/i;

/** Rejects the job with a clear message and gives its counts back, like a rejected upload (R4.6). */
async function reject(
	token: string,
	code: string,
	message: string,
): Promise<DownloadResult> {
	await updateJob(token, { state: "rejected", error: { code, message } });
	await limiter(env).giveBack(token);
	log.info("link_rejected", { tokenPrefix: tokenPrefix(token), code });
	return { ok: false };
}

/**
 * The Workflow `download` step (R2.4 to R2.7, design section 8).
 * Streams the link into an R2 multipart upload in equal 16 MiB parts, so the file never sits in memory.
 */
export async function downloadLink(
	token: string,
	url: string,
): Promise<DownloadResult> {
	const maxBytes = getConfig().MAX_FILE_MB * 1024 * 1024;

	let res: Response;
	try {
		res = await guardedFetch(url);
	} catch (err) {
		if (err instanceof LinkError) return reject(token, err.code, err.message);
		throw err; // Network trouble: let the step retry.
	}
	if (!res.ok || !res.body) {
		return reject(
			token,
			"bad_answer",
			`This link did not answer with a file (HTTP ${res.status}).`,
		);
	}

	const type = res.headers.get("content-type") ?? "";
	if (PAGE_TYPES.test(type)) {
		return reject(
			token,
			"page_link",
			"This link is a web page. Use a direct video file link, or upload the file.",
		);
	}
	if (type && !FILE_TYPES.test(type)) {
		return reject(token, "not_video", "This link is not a direct video file.");
	}
	const declared = Number(res.headers.get("content-length") ?? 0);
	if (declared > maxBytes) {
		return reject(
			token,
			"too_big",
			`This file is over the ${getConfig().MAX_FILE_MB} MB limit.`,
		);
	}

	const key = keys.video(token);
	const upload = await env.BUCKET.createMultipartUpload(key);
	const parts: R2UploadedPart[] = [];
	const reader = res.body.getReader();
	let buffered: Uint8Array[] = [];
	let bufferedBytes = 0;
	let total = 0;
	let headerChecked = false;
	let isQuickTime = false;

	/** Copies the first `size` buffered bytes without taking them. */
	const peek = (size: number): Uint8Array => {
		const out = new Uint8Array(Math.min(size, bufferedBytes));
		let at = 0;
		for (const c of buffered) {
			if (at >= out.length) break;
			const part = c.subarray(0, out.length - at);
			out.set(part, at);
			at += part.length;
		}
		return out;
	};

	/** Joins the buffered chunks and cuts off exactly `size` bytes. */
	const take = (size: number): Uint8Array => {
		const all = new Uint8Array(bufferedBytes);
		let at = 0;
		for (const c of buffered) {
			all.set(c, at);
			at += c.length;
		}
		const rest = all.subarray(size);
		buffered = rest.length ? [rest.slice()] : [];
		bufferedBytes = rest.length;
		return all.subarray(0, size);
	};

	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (value) {
				total += value.length;
				if (total > maxBytes) {
					await reader.cancel();
					await upload.abort();
					return reject(
						token,
						"too_big",
						`This file is over the ${getConfig().MAX_FILE_MB} MB limit.`,
					);
				}
				buffered.push(value);
				bufferedBytes += value.length;
			}
			// The first bytes must be an MP4 or MOV header (R2.4).
			if (!headerChecked && (bufferedBytes >= 64 || done)) {
				// Peek at the first 64 bytes. The buffer itself is left as it is.
				const ftyp = parseFtyp(peek(64));
				if (!ftyp.ok) {
					await reader.cancel();
					await upload.abort();
					return reject(
						token,
						"not_video",
						"This link is not a direct video file.",
					);
				}
				isQuickTime = ftyp.isQuickTime;
				headerChecked = true;
			}
			while (bufferedBytes >= PART_SIZE) {
				parts.push(await upload.uploadPart(parts.length + 1, take(PART_SIZE)));
			}
			if (done) break;
		}
		if (bufferedBytes > 0)
			parts.push(
				await upload.uploadPart(parts.length + 1, take(bufferedBytes)),
			);
		await upload.complete(parts);
	} catch (err) {
		await upload.abort().catch(() => undefined);
		throw err;
	}

	await updateJob(token, {
		state: "checking",
		size: total,
		contentType: isQuickTime ? "video/quicktime" : "video/mp4",
	});
	log.info("link_downloaded", {
		tokenPrefix: tokenPrefix(token),
		sizeBytes: total,
		parts: parts.length,
	});
	return { ok: true };
}
