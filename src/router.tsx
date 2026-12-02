import { createRouter as createTanStackRouter } from "@tanstack/react-router";
// Loads TanStack Start's types, which add the `server` option to file routes.
// The Start Vite plugin does this in routeTree.gen.ts; the standalone router CLI does not.
import type {} from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPreloadStaleTime: 0,
	});

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
