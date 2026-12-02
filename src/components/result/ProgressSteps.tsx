import { CheckIcon, XIcon } from "@animateicons/react/lucide";
import { motion } from "motion/react";
import { Spinner } from "#/components/ui/Spinner";
import { cn } from "#/lib/cn";
import type { JobState } from "#/server/jobs";

type StepStatus = "done" | "current" | "todo" | "failed";

const STEPS = [
	{ id: "uploaded", label: "Uploaded" },
	{ id: "checked", label: "Checked" },
	{ id: "queued", label: "Waiting in line" },
	{ id: "sending", label: "Sent to AI" },
	{ id: "watching", label: "Watching" },
	{ id: "scoring", label: "Scoring" },
	{ id: "done", label: "Done" },
] as const;

/** Index of the step in progress for each state. */
const CURRENT: Record<JobState, number> = {
	uploading: 0,
	checking: 1,
	rejected: 1,
	queued: 2,
	sending: 3,
	watching: 4,
	scoring: 5,
	failed: 5,
	done: 7,
	ungradable: 7,
};

function statusOf(index: number, state: JobState): StepStatus {
	const current = CURRENT[state];
	if (index < current) return "done";
	if (index > current) return "todo";
	return state === "rejected" || state === "failed" ? "failed" : "current";
}

/** Ticks per step (R10.3). "Waiting in line" shows only while queued. */
export function ProgressSteps({ state }: { state: JobState }) {
	const steps = STEPS.filter((s) => s.id !== "queued" || state === "queued");
	const indexOf = (id: string) => STEPS.findIndex((s) => s.id === id);

	return (
		<ol aria-label="Progress" className="flex flex-col gap-1">
			{steps.map((step) => {
				const status = statusOf(indexOf(step.id), state);
				return (
					<li
						key={step.id}
						aria-current={status === "current" ? "step" : undefined}
						className="flex items-center gap-3 py-1.5"
					>
						<StepMark status={status} />
						<span
							className={cn(
								"text-[14px]",
								status === "todo" && "text-ink-3",
								status === "current" && "font-medium text-ink",
								status === "done" && "text-ink-2",
								status === "failed" && "font-medium text-poor",
							)}
						>
							{step.label}
							<span className="sr-only">
								{status === "done"
									? ", done"
									: status === "current"
										? ", in progress"
										: status === "failed"
											? ", stopped"
											: ""}
							</span>
						</span>
					</li>
				);
			})}
		</ol>
	);
}

function StepMark({ status }: { status: StepStatus }) {
	if (status === "current") {
		return (
			<span className="inline-flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent">
				<Spinner className="size-3.5" />
			</span>
		);
	}
	if (status === "done" || status === "failed") {
		const Icon = status === "done" ? CheckIcon : XIcon;
		return (
			<motion.span
				initial={{ scale: 0.6, opacity: 0 }}
				animate={{ scale: 1, opacity: 1 }}
				transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
				className={cn(
					"inline-flex size-6 items-center justify-center rounded-full text-white",
					status === "done" ? "bg-ink" : "bg-poor",
				)}
			>
				<Icon size={14} aria-hidden className="inline-flex" />
			</motion.span>
		);
	}
	return (
		<span
			aria-hidden
			className="inline-flex size-6 rounded-full border border-dashed border-line"
		/>
	);
}
