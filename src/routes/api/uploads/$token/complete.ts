import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getConfig } from "#/server/env";
import { ApiError, handle, NOT_FOUND, readBody } from "#/server/errors";
import { readJob, updateJob } from "#/server/jobs";
import { log, tokenPrefix } from "#/server/log";
import { completeMultipart, keys } from "#/server/r2";
import { TokenSchema } from "#/server/token";

const Body = z.object({
	uploadId: z.string().min(1).max(1024),
	parts: z
		.array(
			z.object({
				partNumber: z.number().int().min(1).max(10_000),
				// R2 ETags are hex, maybe quoted. Checked strictly because they go into XML.
				etag: z.string().regex(/^"?[A-Za-z0-9-]{1,128}"?$/),
			}),
		)
		.min(1)
		.max(64),
});

/** POST /api/uploads/:token/complete: finishes the multipart upload and starts the Workflow. */
export const Route = createFileRoute("/api/uploads/$token/complete")({
	server: {
		handlers: {
			POST: ({ request, params }) =>
				handle("uploads_complete", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					const body = await readBody(request, Body);
					const job = await readJob(token.data);
					if (!job) throw NOT_FOUND();
					if (job.state !== "uploading" || job.uploadId !== body.uploadId) {
						throw new ApiError(
							409,
							"not_uploading",
							"This upload has already finished or was cancelled.",
						);
					}

					const cfg = getConfig();
					await completeMultipart(
						cfg,
						keys.video(job.token),
						body.uploadId,
						body.parts,
					);
					await updateJob(job.token, { state: "checking", uploadId: null });
					await env.GRADE_WORKFLOW.create({
						id: job.token,
						params: { token: job.token, source: "upload" },
					});
					log.info("upload_completed", {
						tokenPrefix: tokenPrefix(job.token),
						parts: body.parts.length,
					});
					return Response.json({ token: job.token });
				}),
		},
	},
});
