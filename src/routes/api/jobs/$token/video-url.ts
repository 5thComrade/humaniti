import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { getConfig } from "#/server/env";
import { handle, NOT_FOUND } from "#/server/errors";
import { readJob } from "#/server/jobs";
import { keys, presignGet } from "#/server/r2";
import { TokenSchema } from "#/server/token";

/** GET /api/jobs/:token/video-url: a signed link to the recording, valid VIDEO_URL_TTL_SEC (R11.3). */
export const Route = createFileRoute("/api/jobs/$token/video-url")({
	server: {
		handlers: {
			GET: ({ params }) =>
				handle("video_url", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					const job = await readJob(token.data);
					if (!job || job.state === "rejected" || job.state === "uploading")
						throw NOT_FOUND();
					const video = await env.BUCKET.head(keys.video(token.data));
					if (!video) throw NOT_FOUND();
					const cfg = getConfig();
					return Response.json(
						{
							url: await presignGet(cfg, keys.video(token.data)),
							expiresAt: new Date(
								Date.now() + cfg.VIDEO_URL_TTL_SEC * 1000,
							).toISOString(),
						},
						{ headers: { "cache-control": "no-store" } },
					);
				}),
		},
	},
});
