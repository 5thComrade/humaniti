import type { z } from "zod";
import { log } from "./log";

/** An error with a message that is safe to show the user. */
export class ApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		readonly extra: Record<string, unknown> = {},
	) {
		super(message);
		this.name = "ApiError";
	}
}

export const NOT_FOUND = () =>
	new ApiError(404, "not_found", "This result has expired or does not exist");

/** Reads a JSON body and checks it with Zod. Bad input is a 400, never a crash. */
export async function readBody<T>(
	request: Request,
	schema: z.ZodType<T>,
): Promise<T> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		throw new ApiError(
			400,
			"bad_request",
			"The request body is not valid JSON.",
		);
	}
	const parsed = schema.safeParse(body);
	if (!parsed.success)
		throw new ApiError(
			400,
			"bad_request",
			"The request is missing or has wrong fields.",
		);
	return parsed.data;
}

/** Runs a handler body: ApiError becomes its JSON answer, anything else a plain 500. No stack traces. */
export async function handle(
	route: string,
	fn: () => Promise<Response>,
): Promise<Response> {
	try {
		return await fn();
	} catch (err) {
		if (err instanceof ApiError) {
			return Response.json(
				{ code: err.code, message: err.message, ...err.extra },
				{ status: err.status },
			);
		}
		log.error("api_error", {
			route,
			name: err instanceof Error ? err.name : "unknown",
		});
		return Response.json(
			{
				code: "server_error",
				message: "Something went wrong on our side. Please try again.",
			},
			{ status: 500 },
		);
	}
}
