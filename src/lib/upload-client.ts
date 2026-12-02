import { formatTime } from "#/grading/time";

export type Limits = {
	maxFileMb: number;
	minMinutes: number;
	maxMinutes: number;
};

export class UploadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "UploadError";
	}
}

const PARALLEL_PARTS = 3;
const PART_RETRIES = 3;

/** Browser checks give fast feedback. The server checks decide (R1.3 to R1.5). */
export function checkFileInBrowser(file: File, limits: Limits): string | null {
	if (!/\.(mp4|mov)$/i.test(file.name)) {
		return "Only MP4 and MOV files work. Pick a .mp4 or .mov recording.";
	}
	if (file.size > limits.maxFileMb * 1024 * 1024) {
		return `This file is ${Math.ceil(file.size / 1024 / 1024)} MB. The limit is ${limits.maxFileMb} MB.`;
	}
	return null;
}

export function checkLengthInBrowser(
	durationSec: number | null,
	limits: Limits,
): string | null {
	if (durationSec === null) return null;
	if (
		durationSec < limits.minMinutes * 60 ||
		durationSec > limits.maxMinutes * 60
	) {
		return `This video is ${formatTime(durationSec)} long. Videos must be ${limits.minMinutes} to ${limits.maxMinutes} minutes.`;
	}
	return null;
}

/** Reads the length with a hidden video element. Returns null when the browser can't read it (some MOV files). */
export function readDuration(
	file: File,
	timeoutMs = 8000,
): Promise<number | null> {
	return new Promise((resolve) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		const done = (value: number | null) => {
			clearTimeout(timer);
			video.removeAttribute("src");
			video.load();
			URL.revokeObjectURL(url);
			resolve(value);
		};
		const timer = setTimeout(() => done(null), timeoutMs);
		video.preload = "metadata";
		video.muted = true;
		video.onloadedmetadata = () =>
			done(Number.isFinite(video.duration) ? video.duration : null);
		video.onerror = () => done(null);
		video.src = url;
	});
}

type StartAnswer = {
	token: string;
	uploadId: string;
	partSize: number;
	partUrls: string[];
};

async function postJson<T>(
	url: string,
	body: unknown,
	signal?: AbortSignal,
): Promise<T> {
	const res = await fetch(url, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
		signal,
	});
	if (res.status === 204) return undefined as T;
	const data = (await res.json().catch(() => null)) as {
		message?: string;
	} | null;
	if (!res.ok)
		throw new UploadError(
			data?.message ?? "The server did not answer. Please try again.",
		);
	return data as T;
}

/** PUTs one part with progress. Resolves with the part's ETag. */
function putPart(
	url: string,
	blob: Blob,
	onBytes: (sent: number) => void,
	signal: AbortSignal,
): Promise<string> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		const onAbort = () => xhr.abort();
		signal.addEventListener("abort", onAbort, { once: true });
		xhr.open("PUT", url);
		xhr.upload.onprogress = (e) => onBytes(e.loaded);
		xhr.onload = () => {
			signal.removeEventListener("abort", onAbort);
			const etag = xhr.getResponseHeader("ETag");
			if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
			else reject(new Error(`Part upload failed with status ${xhr.status}`));
		};
		xhr.onerror = () => reject(new Error("Network error"));
		xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
		xhr.send(blob);
	});
}

async function putPartWithRetry(
	url: string,
	blob: Blob,
	onBytes: (sent: number) => void,
	signal: AbortSignal,
): Promise<string> {
	for (let attempt = 1; ; attempt++) {
		try {
			return await putPart(url, blob, onBytes, signal);
		} catch (err) {
			if (signal.aborted || attempt > PART_RETRIES) throw err;
			onBytes(0);
			await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
		}
	}
}

export type UploadCallbacks = {
	onProgress: (sentBytes: number, totalBytes: number) => void;
	signal: AbortSignal;
};

/**
 * Sends the file straight to R2 in parts, 3 at a time, each retried up to 3 times (R1.6, R1.9).
 * On cancel or failure it aborts the upload, so no part is left behind (R1.10).
 * Resolves with the job token.
 */
export async function uploadRecording(
	file: File,
	durationSec: number | null,
	{ onProgress, signal }: UploadCallbacks,
): Promise<string> {
	const start = await postJson<StartAnswer>(
		"/api/uploads",
		{
			fileName: file.name,
			size: file.size,
			durationSec: durationSec ?? undefined,
		},
		signal,
	);

	const sentPerPart = new Array<number>(start.partUrls.length).fill(0);
	const report = () =>
		onProgress(
			sentPerPart.reduce((a, b) => a + b, 0),
			file.size,
		);
	const etags = new Array<string>(start.partUrls.length);
	let next = 0;

	const worker = async () => {
		while (next < start.partUrls.length) {
			const i = next++;
			const blob = file.slice(i * start.partSize, (i + 1) * start.partSize);
			etags[i] = await putPartWithRetry(
				start.partUrls[i],
				blob,
				(sent) => {
					sentPerPart[i] = sent;
					report();
				},
				signal,
			);
			sentPerPart[i] = blob.size;
			report();
		}
	};

	try {
		await Promise.all(
			Array.from(
				{ length: Math.min(PARALLEL_PARTS, start.partUrls.length) },
				worker,
			),
		);
	} catch (err) {
		// Best effort: free the parts and the counts. The bucket rule also drops unfinished uploads after a day.
		await postJson(`/api/uploads/${start.token}/abort`, {
			uploadId: start.uploadId,
		}).catch(() => undefined);
		if (signal.aborted) throw err;
		throw new UploadError(
			"The upload stopped. Check your connection and try again.",
		);
	}

	await postJson(`/api/uploads/${start.token}/complete`, {
		uploadId: start.uploadId,
		parts: etags.map((etag, i) => ({ partNumber: i + 1, etag })),
	});
	return start.token;
}
