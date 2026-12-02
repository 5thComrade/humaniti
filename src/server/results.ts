import { env } from "cloudflare:workers";
import type { Result } from "../grading/result";
import { keys } from "./r2";

export async function writeResult(
	token: string,
	result: Result,
): Promise<void> {
	await env.BUCKET.put(keys.result(token), JSON.stringify(result), {
		httpMetadata: { contentType: "application/json" },
	});
}

/** The result is written by our own Workflow, so it is trusted as stored. */
export async function readResult(token: string): Promise<Result | null> {
	const obj = await env.BUCKET.get(keys.result(token));
	return obj ? ((await obj.json()) as Result) : null;
}
