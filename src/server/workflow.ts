import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from "cloudflare:workers";

export type GradePayload = {
	token: string;
	source: "upload" | "link";
	url?: string;
};

/** Checks, queues, sends to Gemini, grades and cleans up. Steps are added in Groups 2, 3 and 5. */
export class GradeWorkflow extends WorkflowEntrypoint<Env, GradePayload> {
	async run(_event: WorkflowEvent<GradePayload>, _step: WorkflowStep) {}
}
