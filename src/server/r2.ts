import { AwsClient } from "aws4fetch";
import type { Config } from "./env";

/**
 * R2 through its S3 API, for the browser's signed links and multipart uploads.
 * The Worker's own reads and writes use the BUCKET binding instead (see jobs.ts).
 */

export const PART_SIZE = 16 * 1024 * 1024;
export const PART_URL_TTL_SEC = 3600;

export const keys = {
	video: (token: string) => `jobs/${token}/video`,
	job: (token: string) => `jobs/${token}/job.json`,
	result: (token: string) => `jobs/${token}/result.json`,
};

export type UploadedPart = { partNumber: number; etag: string };

function client(cfg: Config) {
	return new AwsClient({
		service: "s3",
		region: "auto",
		accessKeyId: cfg.R2_ACCESS_KEY_ID,
		secretAccessKey: cfg.R2_SECRET_ACCESS_KEY,
		retries: 2,
	});
}

function objectUrl(
	cfg: Config,
	key: string,
	query: Record<string, string> = {},
): string {
	const url = new URL(
		`https://${cfg.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${cfg.R2_BUCKET_NAME}/${key}`,
	);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	return url.toString();
}

async function presign(
	cfg: Config,
	method: "GET" | "PUT",
	url: string,
	ttlSec: number,
) {
	const withTtl = new URL(url);
	withTtl.searchParams.set("X-Amz-Expires", String(ttlSec));
	const signed = await client(cfg).sign(withTtl.toString(), {
		method,
		aws: { signQuery: true },
	});
	return signed.url;
}

async function expectOk(res: Response, what: string): Promise<string> {
	const body = await res.text();
	// S3 can answer 200 with an <Error> body on complete.
	if (!res.ok || body.includes("<Error>"))
		throw new Error(`R2 ${what} failed with status ${res.status}`);
	return body;
}

export async function createMultipart(
	cfg: Config,
	key: string,
	contentType: string,
): Promise<string> {
	const res = await client(cfg).fetch(`${objectUrl(cfg, key)}?uploads`, {
		method: "POST",
		headers: { "content-type": contentType },
	});
	const body = await expectOk(res, "create upload");
	const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(body)?.[1];
	if (!uploadId) throw new Error("R2 create upload gave no upload id");
	return uploadId;
}

export function presignParts(
	cfg: Config,
	key: string,
	uploadId: string,
	count: number,
): Promise<string[]> {
	return Promise.all(
		Array.from({ length: count }, (_, i) =>
			presign(
				cfg,
				"PUT",
				objectUrl(cfg, key, { partNumber: String(i + 1), uploadId }),
				PART_URL_TTL_SEC,
			),
		),
	);
}

export async function completeMultipart(
	cfg: Config,
	key: string,
	uploadId: string,
	parts: readonly UploadedPart[],
): Promise<void> {
	const xml = [...parts]
		.sort((a, b) => a.partNumber - b.partNumber)
		.map(
			(p) =>
				`<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${p.etag}</ETag></Part>`,
		)
		.join("");
	const res = await client(cfg).fetch(objectUrl(cfg, key, { uploadId }), {
		method: "POST",
		headers: { "content-type": "application/xml" },
		body: `<CompleteMultipartUpload>${xml}</CompleteMultipartUpload>`,
	});
	await expectOk(res, "complete upload");
}

export async function abortMultipart(
	cfg: Config,
	key: string,
	uploadId: string,
): Promise<void> {
	const res = await client(cfg).fetch(objectUrl(cfg, key, { uploadId }), {
		method: "DELETE",
	});
	// 404 means it is already gone, which is the goal.
	if (!res.ok && res.status !== 404)
		throw new Error(`R2 abort upload failed with status ${res.status}`);
}

/** A short-lived GET link for video playback (R11.3). */
export function presignGet(cfg: Config, key: string): Promise<string> {
	return presign(cfg, "GET", objectUrl(cfg, key), cfg.VIDEO_URL_TTL_SEC);
}
