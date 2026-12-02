import { z } from "zod";

/**
 * Gemini by REST, no SDK (design section 11).
 * Files API uploads are resumable: start, chunks with an offset, the last one finalizes.
 */

const API = "https://generativelanguage.googleapis.com";
export const CHUNK_SIZE = 8 * 1024 * 1024;

/** An error with a message that is safe to show the user. `retry` is false for 4xx. */
export class GeminiError extends Error {
	constructor(
		readonly status: number,
		readonly userMessage: string,
		readonly retry: boolean,
	) {
		super(`Gemini answered ${status}`);
		this.name = "GeminiError";
	}
}

function fail(res: Response, what: string): never {
	const retry = res.status === 429 || res.status >= 500;
	throw new GeminiError(
		res.status,
		// The HTTP status at the end makes a failure easy to trace. It holds nothing secret.
		retry
			? `The AI service is busy (${what}, HTTP ${res.status}). Please try again in a few minutes.`
			: `The AI service refused the ${what} (HTTP ${res.status}).`,
		retry,
	);
}

const headers = (apiKey: string, extra: Record<string, string> = {}) => ({
	"x-goog-api-key": apiKey,
	...extra,
});

/** Our own file id, so cleanup can always find the file. Lowercase, 35 characters. */
export async function geminiFileId(token: string): Promise<string> {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(token),
	);
	const hex = [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
	return `cg-${hex.slice(0, 32)}`;
}

/** Starts a resumable upload. Returns the upload URL. */
export async function startUpload(
	apiKey: string,
	fileId: string,
	size: number,
	mimeType: string,
): Promise<string> {
	const res = await fetch(`${API}/upload/v1beta/files`, {
		method: "POST",
		headers: headers(apiKey, {
			"X-Goog-Upload-Protocol": "resumable",
			"X-Goog-Upload-Command": "start",
			"X-Goog-Upload-Header-Content-Length": String(size),
			"X-Goog-Upload-Header-Content-Type": mimeType,
			"content-type": "application/json",
		}),
		body: JSON.stringify({
			file: { name: `files/${fileId}`, displayName: fileId },
		}),
	});
	if (!res.ok) fail(res, "upload start");
	const url = res.headers.get("x-goog-upload-url");
	if (!url)
		throw new GeminiError(
			502,
			"The AI service did not start the upload.",
			true,
		);
	return url;
}

/** How many bytes Gemini has for this upload, and whether it is finalized. Used on retry. */
export async function queryUpload(
	uploadUrl: string,
): Promise<{ received: number; final: boolean }> {
	const res = await fetch(uploadUrl, {
		method: "POST",
		headers: { "X-Goog-Upload-Command": "query" },
	});
	if (!res.ok) fail(res, "upload check");
	return {
		received: Number(res.headers.get("x-goog-upload-size-received") ?? 0),
		final: res.headers.get("x-goog-upload-status") === "final",
	};
}

/** Sends one chunk at its offset. The last chunk also finalizes. */
export async function sendChunk(
	uploadUrl: string,
	offset: number,
	bytes: ArrayBuffer,
	last: boolean,
): Promise<void> {
	const res = await fetch(uploadUrl, {
		method: "POST",
		headers: {
			"X-Goog-Upload-Offset": String(offset),
			"X-Goog-Upload-Command": last ? "upload, finalize" : "upload",
		},
		body: bytes,
	});
	if (!res.ok) fail(res, "upload");
}

const FileSchema = z.object({
	name: z.string(),
	uri: z.string(),
	mimeType: z.string().optional(),
	state: z.enum(["STATE_UNSPECIFIED", "PROCESSING", "ACTIVE", "FAILED"]),
});

export type GeminiFile = z.infer<typeof FileSchema>;

export async function getFile(
	apiKey: string,
	fileId: string,
): Promise<GeminiFile> {
	const res = await fetch(`${API}/v1beta/files/${fileId}`, {
		headers: headers(apiKey),
	});
	if (!res.ok) fail(res, "file check");
	const parsed = FileSchema.safeParse(await res.json());
	if (!parsed.success)
		throw new GeminiError(
			502,
			"The AI service sent an unexpected file answer.",
			true,
		);
	return parsed.data;
}

/** Deletes the file. Already gone counts as done (R5.8). */
export async function deleteFile(
	apiKey: string,
	fileId: string,
): Promise<void> {
	const res = await fetch(`${API}/v1beta/files/${fileId}`, {
		method: "DELETE",
		headers: headers(apiKey),
	});
	// Gemini answers 403, not 404, for a file that does not exist. Both mean "already gone".
	if (!res.ok && res.status !== 403 && res.status !== 404)
		fail(res, "file delete");
}

const GenerateSchema = z.object({
	candidates: z
		.array(
			z.object({
				finishReason: z.string().optional(),
				content: z
					.object({
						parts: z.array(
							z.object({
								text: z.string().optional(),
								thought: z.boolean().optional(),
							}),
						),
					})
					.optional(),
			}),
		)
		.optional(),
	usageMetadata: z
		.object({
			promptTokenCount: z.number().optional(),
			candidatesTokenCount: z.number().optional(),
			thoughtsTokenCount: z.number().optional(),
		})
		.optional(),
});

export type Analysis = {
	text: string;
	tokens: { input: number; output: number; thinking: number };
};

export type AnalyseInput = {
	apiKey: string;
	model: string;
	fileUri: string;
	mimeType: string;
	fps: number;
	systemText: string;
	schema: unknown;
};

/** One structured-output call over the whole video (R5.4, R5.5). */
export async function analyse(input: AnalyseInput): Promise<Analysis> {
	const res = await fetch(
		`${API}/v1beta/models/${input.model}:generateContent`,
		{
			method: "POST",
			headers: headers(input.apiKey, { "content-type": "application/json" }),
			body: JSON.stringify({
				systemInstruction: { parts: [{ text: input.systemText }] },
				contents: [
					{
						role: "user",
						parts: [
							{
								fileData: { fileUri: input.fileUri, mimeType: input.mimeType },
								videoMetadata: { fps: input.fps },
								mediaProcessing: "STATIC",
							},
							{ text: "Grade this class recording. Answer in the JSON shape." },
						],
					},
				],
				generationConfig: {
					mediaResolution: "MEDIA_RESOLUTION_LOW",
					responseFormat: {
						text: { mimeType: "APPLICATION_JSON", schema: input.schema },
					},
				},
			}),
		},
	);
	if (!res.ok) fail(res, "analysis");
	const parsed = GenerateSchema.safeParse(await res.json());
	if (!parsed.success)
		throw new GeminiError(
			502,
			"The AI service sent an unexpected answer.",
			true,
		);
	const candidate = parsed.data.candidates?.[0];
	const text = (candidate?.content?.parts ?? [])
		.filter((p) => !p.thought && p.text)
		.map((p) => p.text)
		.join("");
	if (candidate?.finishReason && candidate.finishReason !== "STOP") {
		throw new GeminiError(
			502,
			`The AI stopped early (${candidate.finishReason}).`,
			false,
		);
	}
	if (!text) throw new GeminiError(502, "The AI gave no answer.", true);
	const usage = parsed.data.usageMetadata ?? {};
	return {
		text,
		tokens: {
			input: usage.promptTokenCount ?? 0,
			output: usage.candidatesTokenCount ?? 0,
			thinking: usage.thoughtsTokenCount ?? 0,
		},
	};
}
