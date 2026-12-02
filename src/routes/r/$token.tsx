import { useIconHover } from "@animateicons/react";
import {
	CheckIcon,
	ClockIcon,
	CloudUploadIcon,
	EyeIcon,
	FilmIcon,
	GaugeIcon,
	LinkIcon,
	RotateCcwIcon,
	ShieldCheckIcon,
} from "@animateicons/react/lucide";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { ClassTimeline } from "#/components/result/ClassTimeline";
import { DeleteNow } from "#/components/result/DeleteDialog";
import { GradeCard } from "#/components/result/GradeCard";
import { Highlights } from "#/components/result/Highlights";
import { ItemBars } from "#/components/result/ItemBars";
import { ProgressSteps } from "#/components/result/ProgressSteps";
import { PlayerProvider } from "#/components/result/player-context";
import { ResultFooter } from "#/components/result/ResultFooter";
import { RubricTable } from "#/components/result/RubricTable";
import { VideoPlayer } from "#/components/result/VideoPlayer";
import { Alert } from "#/components/ui/Alert";
import { buttonClass } from "#/components/ui/Button";
import type { AnimatedIcon } from "#/components/ui/icon";
import type { Result } from "#/grading/result";
import { formatTime } from "#/grading/time";
import { cn } from "#/lib/cn";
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

const ordinal = (n: number) => {
	const tail =
		n % 100 >= 11 && n % 100 <= 13
			? "th"
			: (["th", "st", "nd", "rd"][n % 10] ?? "th");
	return `${n}${tail}`;
};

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
	const [deleted, setDeleted] = useState(false);
	const onDeleted = () => setDeleted(true);

	if (deleted) return <DeletedView />;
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
	if (job.result) {
		return (
			<div className="pt-6 sm:pt-10">
				<FileHeader job={job} />
				<FinishedResult
					token={token}
					job={job}
					result={job.result}
					onDeleted={onDeleted}
				/>
			</div>
		);
	}
	return (
		<div className="pt-6 sm:pt-10">
			<FileHeader job={job} />
			<div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
				<div className="flex min-h-[280px] flex-col justify-center rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
					<StateMessage job={job} />
				</div>
				<aside
					aria-label="Job progress"
					className="self-start rounded-2xl border border-line bg-surface p-5 shadow-card lg:sticky lg:top-6"
				>
					<ProgressSteps state={job.state} failedAt={job.failedAt} />
					{offline && (
						<output className="mt-4 block text-[13px] text-ink-2">
							Lost connection. Retrying...
						</output>
					)}
					<div className="mt-4 border-t border-line pt-4">
						<DeleteNow
							token={token}
							running={job.state !== "rejected" && job.state !== "failed"}
							onDeleted={onDeleted}
						/>
					</div>
				</aside>
			</div>
		</div>
	);
}

/**
 * The finished page. Desktop: video and proof strip left, grade right. Phone: grade first (R11.1).
 * Everything below shares one player, so any timestamp or marker can jump the video.
 */
function FinishedResult({
	token,
	job,
	result,
	onDeleted,
}: {
	token: string;
	job: PublicJob;
	result: Result;
	onDeleted: () => void;
}) {
	const graded = result.outcome === "graded";
	return (
		<PlayerProvider>
			<div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
				<div className="order-first lg:order-none lg:col-start-2 lg:row-start-1">
					<GradeCard result={result} />
				</div>
				<section
					aria-label="Recording"
					className="rounded-2xl border border-line bg-surface p-4 shadow-card lg:col-start-1 lg:row-start-1"
				>
					<VideoPlayer token={token} />
					{job.durationSec !== null && result.timeline.length > 0 && (
						<ClassTimeline result={result} durationSec={job.durationSec} />
					)}
				</section>
			</div>
			<div className="mt-6 flex flex-col gap-6">
				{graded && (
					<Highlights strengths={result.strengths} fixes={result.fixes} />
				)}
				{graded && <ItemBars items={result.items} />}
				<RubricTable items={result.items} />
				<ResultFooter
					result={result}
					deleteAt={job.deleteAt}
					extra={
						<DeleteNow token={token} running={false} onDeleted={onDeleted} />
					}
				/>
			</div>
		</PlayerProvider>
	);
}

/** After "Delete now" (R18.5). */
function DeletedView() {
	return (
		<div className="mx-auto max-w-[560px] pt-16">
			<Alert tone="success" title="Deleted" action={<GradeAnother />}>
				The recording and its result are gone. This link no longer opens
				anything.
			</Alert>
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
					{job.size > 0 ? mb(job.size) : "From a link"}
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
			return job.source === "link" ? (
				<Waiting
					Icon={LinkIcon}
					tone="bg-accent-soft text-accent"
					title="Downloading the video from your link"
					text="It goes straight into private storage, then gets the same checks as an upload."
				/>
			) : (
				<Waiting
					Icon={CloudUploadIcon}
					tone="bg-average-soft text-average-ink"
					title="Upload not finished"
					text="This upload did not complete. Upload the recording again."
				/>
			);
		case "checking":
			return (
				<Waiting
					Icon={ShieldCheckIcon}
					tone="bg-accent-soft text-accent"
					title="Checking the file"
					text="Reading the video header: format, length, picture and sound."
				/>
			);
		case "queued":
			return (
				<Waiting
					Icon={ClockIcon}
					tone="bg-good-soft text-good"
					title={
						job.queuePosition && job.queuePosition > 1
							? `Checked and waiting in line, ${ordinal(job.queuePosition)}`
							: "Checked, starting soon"
					}
					text="The analysis starts when a slot is free. You can leave this page and come back with the same link."
				>
					<CheckedFacts job={job} />
				</Waiting>
			);
		case "sending":
			return (
				<Waiting
					Icon={CloudUploadIcon}
					tone="bg-accent-soft text-accent"
					title="Sending the recording to the AI"
					text={timeLeftText(job)}
				/>
			);
		case "watching":
			return (
				<Waiting
					Icon={EyeIcon}
					tone="bg-good-soft text-good"
					title="The AI is watching and listening"
					text={timeLeftText(job)}
				/>
			);
		case "scoring":
			return (
				<Waiting
					Icon={GaugeIcon}
					tone="bg-excellent-soft text-excellent"
					title="Scoring"
					text="Checking the evidence and setting the grade in code."
				/>
			);
		default:
			return (
				<Waiting
					Icon={ClockIcon}
					tone="bg-accent-soft text-accent"
					title="Working on it"
					text="This page updates by itself."
				/>
			);
	}
}

/** A rough guess from the video length (R10.5). Tuned after the first real runs. */
function timeLeftText(job: PublicJob): string {
	const minutes = Math.ceil(2 + ((job.durationSec ?? 1800) / 60) * 0.08);
	const started = job.analysisStartedAt
		? Date.parse(job.analysisStartedAt)
		: Date.now();
	const left = Math.max(
		1,
		Math.round(minutes - (Date.now() - started) / 60_000),
	);
	return `About ${left} min left. You can leave this page and come back with the same link.`;
}

/** What the server check confirmed, in green: the file is real and complete. */
function CheckedFacts({ job }: { job: PublicJob }) {
	const facts = [
		"Real video file",
		job.durationSec !== null ? `${formatTime(job.durationSec)} long` : null,
		"Picture and sound",
	].filter((f): f is string => f !== null);
	return (
		<ul aria-label="File checks passed" className="mt-4 flex flex-wrap gap-2">
			{facts.map((f) => (
				<li
					key={f}
					className="inline-flex items-center gap-1.5 rounded-full bg-excellent-soft py-1 pr-3 pl-1.5 text-[13px] font-medium text-ink"
				>
					<span className="inline-flex size-4 items-center justify-center rounded-full bg-excellent text-white">
						<CheckIcon size={11} aria-hidden className="inline-flex" />
					</span>
					{f}
				</li>
			))}
		</ul>
	);
}

function Waiting({
	Icon,
	tone,
	title,
	text,
	children,
}: {
	Icon: AnimatedIcon;
	tone: string;
	title: string;
	text: string;
	children?: ReactNode;
}) {
	return (
		<motion.div
			key={title}
			initial={{ opacity: 0, y: 6 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
			className="flex max-w-[60ch] gap-4"
		>
			<span
				className={cn(
					"inline-flex size-11 shrink-0 items-center justify-center rounded-xl",
					tone,
				)}
			>
				<Icon size={22} aria-hidden className="inline-flex" />
			</span>
			<div>
				<h2 className="text-[18px] leading-[26px] font-semibold">{title}</h2>
				<p className="mt-1 text-ink-2">{text}</p>
				{children}
			</div>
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
