import { createFileRoute } from "@tanstack/react-router";
import { UploadCard } from "#/components/upload/UploadCard";
import { RUBRIC } from "#/grading/rubric";
import { getLimits } from "#/server/limits";

export const Route = createFileRoute("/")({
	loader: () => getLimits(),
	component: Home,
});

const STEPS = [
	{
		title: "Upload",
		text: "Drop an MP4 or MOV, up to 90 minutes. It goes straight to private storage.",
	},
	{
		title: "AI watches and listens",
		text: "Gemini reviews the whole class, picture and sound, in any language. It scores 12 items, each with timestamps.",
	},
	{
		title: "Code sets the grade",
		text: "Fixed weights turn the scores into Poor, Average, Good or Excellent. Same scores, same grade.",
	},
];

const MAX_WEIGHT = Math.max(...RUBRIC.map((i) => i.weight));

function Home() {
	const limits = Route.useLoaderData();
	return (
		<div className="pt-8 sm:pt-14">
			<div className="mx-auto max-w-[720px]">
				<h1 className="text-balance text-[28px] leading-[34px] font-semibold tracking-[-0.015em] sm:text-[36px] sm:leading-[42px]">
					Grade a class recording, with proof
				</h1>
				<p className="mt-3 max-w-[60ch] text-[16px] leading-[26px] text-ink-2">
					Upload one recorded chess class. You get a grade and the moments
					behind it. Click any moment to see it in the video.
				</p>
				<div className="mt-8">
					<UploadCard limits={limits} />
				</div>
			</div>

			<section
				aria-labelledby="how-title"
				className="mx-auto mt-20 max-w-[960px]"
			>
				<h2 id="how-title" className="text-[18px] leading-[26px] font-semibold">
					How grading works
				</h2>
				<ol className="mt-5 grid gap-8 sm:grid-cols-3 sm:gap-6">
					{STEPS.map((s, i) => (
						<li key={s.title} className="relative border-t border-line pt-4">
							<span
								aria-hidden
								className="absolute -top-px left-0 h-px w-10 bg-ink"
							/>
							<p className="font-semibold text-ink">
								<span className="tabular mr-2 font-mono text-ink-2">
									{i + 1}
								</span>
								{s.title}
							</p>
							<p className="mt-1 text-[14px] leading-[22px] text-ink-2">
								{s.text}
							</p>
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
					<p className="text-[13px] text-ink-2">Weights add up to 100</p>
				</div>
				<ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
					{RUBRIC.map((item) => (
						<li
							key={item.id}
							className="flex items-center gap-4 border-b border-line py-3"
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
								className="h-1.5 w-24 overflow-hidden rounded-full bg-line"
							>
								<span
									className="block h-full rounded-full bg-ink/70"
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
