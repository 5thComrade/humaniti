import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getConfig } from "#/server/env";
import { ApiError, handle, readBody } from "#/server/errors";
import { newJob, writeJob } from "#/server/jobs";
import { limiter, limitMessage } from "#/server/limiter";
import { checkHostDns, checkLinkShape, LinkError } from "#/server/link-guard";
import { log, tokenPrefix } from "#/server/log";
import { hashIp, newToken } from "#/server/token";

const Body = z.object({ url: z.string().trim().min(1).max(2048) });

/** A readable file name from the link's last path part, for the result page. */
function nameFromUrl(url: URL): string {
	const last = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
	let name = last;
	try {
		name = decodeURIComponent(last);
	} catch {
		// Keep the raw text.
	}
	name = name.replace(/[^\w.\- ()]/g, "_").slice(0, 120);
	return name || "linked-video.mp4";
}

/**
 * POST /api/links: checks the link, reserves the limits, starts the Workflow, which downloads.
 * Quick checks run here for a fast answer. The Workflow checks again at every hop (R2).
 */
export const Route = createFileRoute("/api/links")({
	server: {
		handlers: {
			POST: ({ request }) =>
				handle("links", async () => {
					const cfg = getConfig();
					const body = await readBody(request, Body);
					let url: URL;
					try {
						url = checkLinkShape(body.url);
						await checkHostDns(url.hostname);
					} catch (err) {
						if (err instanceof LinkError)
							throw new ApiError(400, err.code, err.message);
						throw err;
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
						const fileName = nameFromUrl(url);
						await writeJob(
							newJob({
								token,
								source: "link",
								fileName,
								size: 0,
								contentType: /\.mov$/i.test(fileName)
									? "video/quicktime"
									: "video/mp4",
								uploadId: null,
							}),
						);
						await env.GRADE_WORKFLOW.create({
							id: token,
							params: { token, source: "link", url: url.toString() },
						});
						log.info("link_started", { tokenPrefix: tokenPrefix(token) });
						return Response.json({ token, fileName });
					} catch (err) {
						await limiter(env).giveBack(token);
						throw err;
					}
				}),
		},
	},
});
