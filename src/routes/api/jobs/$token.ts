import { createFileRoute } from "@tanstack/react-router";
import { handle, NOT_FOUND } from "#/server/errors";
import { publicJob, readJob } from "#/server/jobs";
import { TokenSchema } from "#/server/token";

/** GET /api/jobs/:token: the job's state for the result page to poll (R10.4, R10.6). */
export const Route = createFileRoute("/api/jobs/$token")({
	server: {
		handlers: {
			GET: ({ params }) =>
				handle("jobs_get", async () => {
					const token = TokenSchema.safeParse(params.token);
					if (!token.success) throw NOT_FOUND();
					const job = await readJob(token.data);
					if (!job) throw NOT_FOUND();
					return Response.json(publicJob(job), {
						headers: { "cache-control": "no-store" },
					});
				}),
		},
	},
});
