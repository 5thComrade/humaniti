import { createFileRoute } from "@tanstack/react-router";
import { deleteJob } from "#/server/delete-job";
import { handle, NOT_FOUND } from "#/server/errors";
import { publicJob, readJob } from "#/server/jobs";
import { readResult } from "#/server/results";
import { TokenSchema } from "#/server/token";

/**
 * GET /api/jobs/:token: the job's state for the result page to poll (R10.4, R10.6).
 * Pass `?result=1` to also get result.json once the job is done.
 */
export const Route = createFileRoute("/api/jobs/$token")({
	server: {
		handlers: {
			GET: ({ request, params }) =>
				handle("jobs_get", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					const job = await readJob(token.data);
					if (!job) throw NOT_FOUND();
					const wantsResult =
						new URL(request.url).searchParams.get("result") === "1";
					const finished = job.state === "done" || job.state === "ungradable";
					const result =
						wantsResult && finished ? await readResult(token.data) : null;
					return Response.json(
						{ ...publicJob(job), result },
						{ headers: { "cache-control": "no-store" } },
					);
				}),
			/** DELETE /api/jobs/:token: "Delete now". Anyone with the link may delete (R18.6). */
			DELETE: ({ params }) =>
				handle("jobs_delete", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					if (!(await deleteJob(token.data))) throw NOT_FOUND();
					return new Response(null, { status: 204 });
				}),
		},
	},
});
