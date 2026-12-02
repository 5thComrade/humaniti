import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getConfig } from "#/server/env";
import { ApiError, handle, readBody } from "#/server/errors";
import { newJob, writeJob } from "#/server/jobs";
import { limiter } from "#/server/limiter";
import { log, tokenPrefix } from "#/server/log";
import { createMultipart, keys, PART_SIZE, presignParts } from "#/server/r2";
import { hashIp, newToken } from "#/server/token";

const Body = z.object({
	fileName: z.string().trim().min(1).max(255),
	size: z.number().int().positive(),
	durationSec: z.number().positive().optional(),
});

const EXT = /\.(mp4|mov)$/i;

function limitMessage(
	code: "ip_limit" | "daily_limit" | "busy",
	retryAfterSec: number,
): string {
	if (code === "daily_limit") return "Daily limit reached, try again tomorrow.";
	if (code === "busy") return "The app is busy, try again in a few minutes.";
	const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
	return `Upload limit reached. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

/**
 * POST /api/uploads: checks the file facts, reserves the limits, then hands the
 * browser signed part URLs. The file body never passes through the Worker (R1.6, R1.7).
 */
export const Route = createFileRoute("/api/uploads")({
	server: {
		handlers: {
			POST: ({ request }) =>
				handle("uploads", async () => {
					const cfg = getConfig();
					const body = await readBody(request, Body);
					const ext = EXT.exec(body.fileName)?.[1]?.toLowerCase();
					if (!ext)
						throw new ApiError(400, "bad_type", "Only MP4 and MOV files work.");
					if (body.size > cfg.MAX_FILE_MB * 1024 * 1024) {
						throw new ApiError(
							400,
							"too_big",
							`This file is over the ${cfg.MAX_FILE_MB} MB limit.`,
						);
					}
					if (
						body.durationSec !== undefined &&
						(body.durationSec < cfg.MIN_MINUTES * 60 ||
							body.durationSec > cfg.MAX_MINUTES * 60)
					) {
						throw new ApiError(
							400,
							"bad_length",
							`Videos must be ${cfg.MIN_MINUTES} to ${cfg.MAX_MINUTES} minutes.`,
						);
					}

					const token = newToken();
					const ip = request.headers.get("CF-Connecting-IP") ?? "local";
					const reserved = await limiter(env).reserve(
						await hashIp(ip, cfg.IP_HASH_SALT),
						token,
						Date.now(),
					);
					if (!reserved.ok) {
						throw new ApiError(
							429,
							reserved.code,
							limitMessage(reserved.code, reserved.retryAfterSec),
							{
								retryAfterSec: reserved.retryAfterSec,
							},
						);
					}

					try {
						const contentType = ext === "mov" ? "video/quicktime" : "video/mp4";
						const key = keys.video(token);
						const uploadId = await createMultipart(cfg, key, contentType);
						const partCount = Math.max(1, Math.ceil(body.size / PART_SIZE));
						const partUrls = await presignParts(cfg, key, uploadId, partCount);
						await writeJob(
							newJob({
								token,
								source: "upload",
								fileName: body.fileName,
								size: body.size,
								contentType,
								uploadId,
							}),
						);
						log.info("upload_started", {
							tokenPrefix: tokenPrefix(token),
							sizeBytes: body.size,
							partCount,
						});
						return Response.json({
							token,
							uploadId,
							partSize: PART_SIZE,
							partUrls,
						});
					} catch (err) {
						await limiter(env).giveBack(token);
						throw err;
					}
				}),
		},
	},
});
