import {
	createRootRoute,
	HeadContent,
	Link,
	Scripts,
} from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "Class Grader" },
			{
				name: "description",
				content:
					"Grade a recorded chess class, with timestamped evidence for every score.",
			},
		],
		links: [{ rel: "stylesheet", href: appCss }],
	}),
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
});

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body className="relative">
				{/* Tinted top band. Page cards overlap its lower edge. */}
				<div
					aria-hidden
					className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[400px] border-b border-accent/10 bg-band"
				/>
				{/* Reduced motion on the device means no movement in the app (ui.md). */}
				<MotionConfig reducedMotion="user">
					<SiteHeader />
					<main className="mx-auto w-full max-w-[1120px] px-4 pb-20 sm:px-6">
						{children}
					</main>
				</MotionConfig>
				<Scripts />
			</body>
		</html>
	);
}

function SiteHeader() {
	return (
		<header className="mx-auto flex w-full max-w-[1120px] items-center px-4 py-5 sm:px-6">
			<Link
				to="/"
				className="group flex items-center gap-2.5 rounded-md no-underline"
			>
				<span
					aria-hidden
					className="grid size-7 grid-cols-2 grid-rows-2 overflow-hidden rounded-md shadow-[0_1px_2px_oklch(0.45_0.2_268/0.3)]"
				>
					<span className="bg-accent" />
					<span className="bg-surface" />
					<span className="bg-surface" />
					<span className="bg-accent" />
				</span>
				<span className="leading-tight">
					<span className="block text-[15px] font-semibold text-ink">
						Class Grader
					</span>
					<span className="block text-[12px] text-ink-2">
						for 8x8 chess classes
					</span>
				</span>
			</Link>
		</header>
	);
}

function NotFound() {
	return (
		<div className="py-24 text-center">
			<h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.01em]">
				Page not found
			</h1>
			<p className="mt-2 text-ink-2">This page does not exist.</p>
			<Link
				to="/"
				className="mt-6 inline-block font-medium text-accent underline"
			>
				Grade a class
			</Link>
		</div>
	);
}
