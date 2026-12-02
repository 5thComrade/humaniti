import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getConfig } from "#/server/env";
import { handle, NOT_FOUND, readBody } from "#/server/errors";
import { readJob } from "#/server/jobs";
import { limiter } from "#/server/limiter";
import { log, tokenPrefix } from "#/server/log";
import { abortMultipart, keys } from "#/server/r2";
import { TokenSchema } from "#/server/token";

const Body = z.object({ uploadId: z.string().min(1).max(1024) });

/** POST /api/uploads/:token/abort: drops the parts, gives the counts back, forgets the job (R1.10). */
export const Route = createFileRoute("/api/uploads/$token/abort")({
	server: {
		handlers: {
			POST: ({ request, params }) =>
				handle("uploads_abort", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					const body = await readBody(request, Body);
					const job = await readJob(token.data);
					if (
						!job ||
						job.state !== "uploading" ||
						job.uploadId !== body.uploadId
					)
						throw NOT_FOUND();

					await abortMultipart(
						getConfig(),
						keys.video(job.token),
						body.uploadId,
					);
					await env.BUCKET.delete(keys.job(job.token));
					await limiter(env).giveBack(job.token);
					log.info("upload_aborted", { tokenPrefix: tokenPrefix(job.token) });
					return new Response(null, { status: 204 });
				}),
		},
	},
});
