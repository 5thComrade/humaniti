import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from "cloudflare:workers";
import { checkFile } from "./check-file";
import { updateJob } from "./jobs";
import { log, tokenPrefix } from "./log";

export type GradePayload = {
	token: string;
	source: "upload" | "link";
	url?: string;
};

/**
 * Checks, queues, sends to Gemini, grades and cleans up (design section 8).
 * Group 2 has the check step. Groups 3 and 5 add the rest.
 */
export class GradeWorkflow extends WorkflowEntrypoint<Env, GradePayload> {
	async run(event: WorkflowEvent<GradePayload>, step: WorkflowStep) {
		const { token } = event.payload;
		try {
			const check = await step.do(
				"check-file",
				{
					retries: { limit: 2, delay: "5 seconds", backoff: "exponential" },
					timeout: "2 minutes",
				},
				() => checkFile(token),
			);
			if (!check.ok) return;
		} catch (err) {
			log.error("workflow_failed", {
				tokenPrefix: tokenPrefix(token),
				name: err instanceof Error ? err.name : "unknown",
			});
			await step.do("mark-failed", () =>
				updateJob(token, {
					state: "failed",
					error: {
						code: "check_failed",
						message: "We could not check this file. Please try again.",
					},
				}).then(() => true),
			);
		}
	}
}
