import handler from "@tanstack/react-start/server-entry";

export { Limiter } from "./server/limiter";
export { GradeWorkflow } from "./server/workflow";

export default {
	// Pass the request only. The handler's 2nd argument is its own options, not Workers' env.
	// Server code reads env from "cloudflare:workers".
	fetch: (request) => handler.fetch(request),
} satisfies ExportedHandler<Env>;
