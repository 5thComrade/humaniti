import {
	CloudUploadIcon,
	EyeIcon,
	GaugeIcon,
} from "@animateicons/react/lucide";
import { createFileRoute } from "@tanstack/react-router";
import { GRADE_STYLE, GradeMark } from "#/components/ui/GradeMark";
import type { AnimatedIcon } from "#/components/ui/icon";
import { RecentUploads } from "#/components/upload/RecentUploads";
import { UploadCard } from "#/components/upload/UploadCard";
import { BANDS, RUBRIC } from "#/grading/rubric";
import { cn } from "#/lib/cn";
import { getLimits } from "#/server/limits";

export const Route = createFileRoute("/")({
	loader: () => getLimits(),
	component: Home,
});

const STEPS: {
	title: string;
	text: string;
	Icon: AnimatedIcon;
	tone: string;
}[] = [
	{
		title: "Upload",
		text: "Drop an MP4 or MOV. It goes straight to private storage.",
		Icon: CloudUploadIcon,
		tone: "bg-accent text-white",
	},
	{
		title: "AI watches and listens",
		text: "Gemini reviews the whole class, picture and sound, in any language. It scores 12 items, each with timestamps.",
		Icon: EyeIcon,
		tone: "bg-good text-white",
	},
	{
		title: "Code sets the grade",
		text: "Fixed weights turn the scores into a grade. Same scores, same grade.",
		Icon: GaugeIcon,
		tone: "bg-excellent text-white",
	},
];

/** Score ranges per grade, lowest first, read from the rubric bands. */
const SCALE = [...BANDS].reverse().map((band, i, all) => ({
	grade: band.grade,
	from: band.min,
	to: i < all.length - 1 ? all[i + 1].min - 1 : 100,
}));

const MAX_WEIGHT = Math.max(...RUBRIC.map((i) => i.weight));

function Home() {
	const limits = Route.useLoaderData();
	return (
		<div className="pt-6 sm:pt-12">
			<div className="mx-auto max-w-[720px]">
				<h1 className="text-balance text-[30px] leading-[36px] font-semibold tracking-[-0.02em] sm:text-[40px] sm:leading-[46px]">
					Grade a class recording,{" "}
					<span className="text-accent">with proof</span>
				</h1>
				<p className="mt-3 max-w-[58ch] text-[16px] leading-[26px] text-ink-2">
					Upload one recorded chess class. You get a grade and the moments
					behind it. Click any moment to see it in the video.
				</p>
				<ul
					aria-label="Grades and their scores"
					className="mt-5 flex flex-wrap gap-2"
				>
					{SCALE.map((s) => (
						<li
							key={s.grade}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border border-white/60 py-1 pr-3 pl-2 text-[13px] shadow-card",
								GRADE_STYLE[s.grade].soft,
							)}
						>
							<GradeMark grade={s.grade} />
							<span className="font-medium text-ink">{s.grade}</span>
							<span className="tabular font-mono text-[12px] text-ink-2">
								{s.from}–{s.to}
							</span>
						</li>
					))}
				</ul>
				<div className="mt-8">
					<UploadCard limits={limits} />
				</div>
				<RecentUploads />
			</div>

			<section
				aria-labelledby="how-title"
				className="mx-auto mt-20 max-w-[960px]"
			>
				<h2 id="how-title" className="text-[18px] leading-[26px] font-semibold">
					How grading works
				</h2>
				<ol className="relative mt-6 grid gap-8 sm:grid-cols-3 sm:gap-6">
					{/* The line that joins the three steps on wide screens. */}
					<span
						aria-hidden
						className="absolute top-5 right-[16%] left-5 hidden h-0.5 rounded-full bg-line sm:block"
					/>
					{STEPS.map(({ title, text, Icon, tone }, i) => (
						<li key={title} className="relative flex gap-4 sm:block">
							<span
								className={cn(
									"relative inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-4 ring-ground",
									tone,
								)}
							>
								<Icon size={18} aria-hidden className="inline-flex" />
							</span>
							<div className="sm:mt-4">
								<p className="font-semibold text-ink">
									<span className="tabular mr-1.5 font-mono text-ink-2">
										{i + 1}.
									</span>
									{title}
								</p>
								<p className="mt-1 max-w-[34ch] text-[14px] leading-[22px] text-ink-2">
									{text}
								</p>
							</div>
						</li>
					))}
				</ol>
			</section>

			<section
				aria-labelledby="rubric-title"
				className="mx-auto mt-20 max-w-[960px]"
			>
				<div className="flex flex-wrap items-baseline justify-between gap-2">
					<h2
						id="rubric-title"
						className="text-[18px] leading-[26px] font-semibold"
					>
						What the grade is made of
					</h2>
					<p className="text-[13px] text-ink-2">
						12 items, weights add up to 100
					</p>
				</div>
				<ul className="mt-5 grid gap-x-10 rounded-2xl border border-line bg-surface px-5 py-2 shadow-card sm:grid-cols-2">
					{RUBRIC.map((item) => (
						<li
							key={item.id}
							className="flex items-center gap-4 border-b border-line py-3 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
						>
							<span className="min-w-0 flex-1">
								<span className="block text-[14px] font-medium text-ink">
									{item.label}
								</span>
								{item.notApplicableWhen && (
									<span className="block text-[13px] text-ink-2">
										Skipped when it does not apply
									</span>
								)}
							</span>
							<span
								aria-hidden
								className="h-1.5 w-24 overflow-hidden rounded-full bg-accent-soft"
							>
								<span
									className="block h-full rounded-full bg-accent"
									style={{ width: `${(item.weight / MAX_WEIGHT) * 100}%` }}
								/>
							</span>
							<span className="tabular w-8 text-right font-mono text-[14px] font-medium text-ink">
								<span className="sr-only">Weight </span>
								{item.weight}
							</span>
						</li>
					))}
				</ul>
				<p className="mt-4 text-[13px] text-ink-2">
					A score of 1 on teacher camera or on rapport caps the grade at
					Average. Fewer than 6 items with evidence means no grade.
				</p>
			</section>
		</div>
	);
}
