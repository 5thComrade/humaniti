import { useIconHover } from "@animateicons/react";
import { FilmIcon, RotateCcwIcon } from "@animateicons/react/lucide";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ProgressSteps } from "#/components/result/ProgressSteps";
import { Alert } from "#/components/ui/Alert";
import { buttonClass } from "#/components/ui/Button";
import { formatTime } from "#/grading/time";
import { useJob } from "#/lib/use-job";
import type { PublicJob } from "#/server/jobs";

export const Route = createFileRoute("/r/$token")({
	head: () => ({
		meta: [
			{ title: "Result - Class Grader" },
			{ name: "robots", content: "noindex" },
		],
	}),
	component: ResultPage,
});

const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

function GradeAnother({ label = "Grade another class" }: { label?: string }) {
	const { ref, triggerProps } = useIconHover();
	return (
		<Link
			to="/"
			className={buttonClass("secondary", "md")}
			{...triggerProps}
			onFocus={() => ref.current?.startAnimation()}
			onBlur={() => ref.current?.stopAnimation()}
		>
			<RotateCcwIcon ref={ref} size={16} aria-hidden className="inline-flex" />
			<span>{label}</span>
		</Link>
	);
}

function ResultPage() {
	const { token } = Route.useParams();
	const view = useJob(token);

	if (view.kind === "loading") return <LoadingView />;
	if (view.kind === "missing") {
		return (
			<div className="mx-auto max-w-[560px] pt-16">
				<Alert
					tone="error"
					title="This result has expired or does not exist"
					action={<GradeAnother />}
				>
					Results are deleted after 7 days. Check the link, or upload the
					recording again.
				</Alert>
			</div>
		);
	}

	const { job, offline } = view;
	return (
		<div className="pt-6 sm:pt-10">
			<FileHeader job={job} />
			<div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
				<div className="flex min-h-[280px] flex-col justify-center rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
					<StateMessage job={job} />
				</div>
				<aside
					aria-label="Job progress"
					className="rounded-2xl border border-line bg-surface p-5 shadow-card"
				>
					<ProgressSteps state={job.state} />
					{offline && (
						<output className="mt-4 block text-[13px] text-ink-2">
							Lost connection. Retrying...
						</output>
					)}
				</aside>
			</div>
		</div>
	);
}

function FileHeader({ job }: { job: PublicJob }) {
	return (
		<div className="flex items-start gap-4">
			<span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-2">
				<FilmIcon size={20} aria-hidden className="inline-flex" />
			</span>
			<div className="min-w-0">
				<h1
					className="truncate text-[20px] leading-[28px] font-semibold tracking-[-0.01em]"
					title={job.fileName}
				>
					{job.fileName}
				</h1>
				<p className="tabular text-[14px] text-ink-2">
					{mb(job.size)}
					{job.durationSec !== null && `, ${formatTime(job.durationSec)} long`}
					{`, deleted on ${new Date(job.deleteAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
				</p>
			</div>
		</div>
	);
}

function StateMessage({ job }: { job: PublicJob }) {
	switch (job.state) {
		case "rejected":
			return (
				<Alert
					tone="error"
					title="This file was not accepted"
					action={<GradeAnother label="Upload another file" />}
				>
					{job.error?.message ?? "The file did not pass the checks."} The file
					has been deleted.
				</Alert>
			);
		case "failed":
			return (
				<Alert
					tone="error"
					title="Analysis failed"
					action={<GradeAnother label="Try again" />}
				>
					{job.error?.message ?? "Something went wrong."} Upload the recording
					again to retry.
				</Alert>
			);
		case "uploading":
			return (
				<Waiting
					title="Upload not finished"
					text="This upload did not complete. Upload the recording again."
				/>
			);
		case "checking":
			return (
				<Waiting
					title="Checking the file"
					text="Reading the video header: format, length, picture and sound."
				/>
			);
		case "queued":
			return (
				<Waiting
					title="Checked and waiting in line"
					text="The file passed every check. The analysis starts when a slot is free. You can leave this page and come back with the same link."
				/>
			);
		default:
			return (
				<Waiting title="Working on it" text="This page updates by itself." />
			);
	}
}

function Waiting({ title, text }: { title: string; text: string }) {
	return (
		<motion.div
			key={title}
			initial={{ opacity: 0, y: 6 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
			className="max-w-[52ch]"
		>
			<h2 className="text-[18px] leading-[26px] font-semibold">{title}</h2>
			<p className="mt-1 text-ink-2">{text}</p>
		</motion.div>
	);
}

function LoadingView() {
	return (
		<div aria-busy="true" className="animate-pulse pt-6 sm:pt-10">
			<span className="sr-only">Loading result</span>
			<div className="flex items-center gap-4">
				<span className="size-11 rounded-xl bg-line" />
				<span className="flex flex-col gap-2">
					<span className="h-4 w-64 max-w-[60vw] rounded bg-line" />
					<span className="h-3 w-40 rounded bg-line" />
				</span>
			</div>
			<div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
				<div className="h-[280px] rounded-2xl bg-line/60" />
				<div className="h-[280px] rounded-2xl bg-line/60" />
			</div>
		</div>
	);
}
