import { CheckIcon, XIcon } from "@animateicons/react/lucide";
import { motion } from "motion/react";
import { Spinner } from "#/components/ui/Spinner";
import { cn } from "#/lib/cn";
import type { FailStage, JobState } from "#/server/jobs";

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

/** A failed job is red at the step where it stopped, not always at Scoring. */
function currentIndex(state: JobState, failedAt: FailStage | null): number {
	return state === "failed" && failedAt ? CURRENT[failedAt] : CURRENT[state];
}

function statusOf(index: number, current: number, state: JobState): StepStatus {
	if (index < current) return "done";
	if (index > current) return "todo";
	return state === "rejected" || state === "failed" ? "failed" : "current";
}

/** Ticks per step (R10.3). "Waiting in line" shows only while queued, or when the wait failed. */
export function ProgressSteps({
	state,
	failedAt = null,
}: {
	state: JobState;
	failedAt?: FailStage | null;
}) {
	const showQueue =
		state === "queued" || (state === "failed" && failedAt === "queued");
	const steps = STEPS.filter((s) => s.id !== "queued" || showQueue);
	const indexOf = (id: string) => STEPS.findIndex((s) => s.id === id);
	const current = currentIndex(state, failedAt);

	return (
		<ol aria-label="Progress" className="flex flex-col">
			{steps.map((step, i) => {
				const status = statusOf(indexOf(step.id), current, state);
				const last = i === steps.length - 1;
				return (
					<li
						key={step.id}
						aria-current={status === "current" ? "step" : undefined}
						className="relative flex items-center gap-3 py-2"
					>
						{/* Rail to the next step: green once this step is done. */}
						{!last && (
							<span
								aria-hidden
								className={cn(
									"absolute top-[calc(50%+12px)] left-[11px] h-[calc(100%-24px)] w-0.5 rounded-full transition-colors duration-300",
									status === "done" ? "bg-excellent/60" : "bg-line",
								)}
							/>
						)}
						<StepMark status={status} />
						<span
							className={cn(
								"text-[14px]",
								status === "todo" && "text-ink-3",
								status === "current" && "font-medium text-ink",
								status === "done" && "text-ink",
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
			<span className="relative inline-flex size-6 items-center justify-center rounded-full bg-accent text-white">
				{/* A soft ring that pulses: this step is live and the page updates by itself. */}
				<motion.span
					aria-hidden
					className="absolute inset-0 rounded-full bg-accent"
					animate={{ scale: [1, 1.7], opacity: [0.35, 0] }}
					transition={{
						duration: 1.6,
						repeat: Number.POSITIVE_INFINITY,
						ease: "easeOut",
					}}
				/>
				<Spinner className="relative size-3.5" />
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
					status === "done" ? "bg-excellent" : "bg-poor",
				)}
			>
				<Icon size={14} aria-hidden className="inline-flex" />
			</motion.span>
		);
	}
	return (
		<span
			aria-hidden
			className="inline-flex size-6 rounded-full border-2 border-line bg-surface"
		/>
	);
}
