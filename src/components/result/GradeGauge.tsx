import { motion } from "motion/react";
import { GRADE_STYLE, GradeMark } from "#/components/ui/GradeMark";
import { BANDS, type Grade } from "#/grading/rubric";
import { cn } from "#/lib/cn";

/** Bands lowest first, with their score ranges. */
const SCALE = [...BANDS].reverse().map((band, i, all) => ({
	grade: band.grade,
	from: band.min,
	to: i < all.length - 1 ? all[i + 1].min : 100,
}));

/** The score on a bar split into the 4 grade bands (R12.1). Labels and values, not color alone (R12.5). */
export function GradeGauge({ score, grade }: { score: number; grade: Grade }) {
	const band = SCALE.find((s) => s.grade === grade);
	return (
		<figure className="mt-5">
			<figcaption className="sr-only">
				{`Score ${score} out of 100. ${grade} covers ${band?.from ?? 0} to ${grade === "Excellent" ? 100 : (band?.to ?? 1) - 1}.`}
			</figcaption>
			<div aria-hidden="true" className="relative pt-7">
				{/* The marker slides in once to the score. */}
				<motion.div
					className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
					initial={{ left: "0%" }}
					animate={{ left: `${score}%` }}
					transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
				>
					<span className="tabular rounded-md bg-ink px-1.5 font-mono text-[12px] leading-[20px] font-semibold text-white">
						{score}
					</span>
					<span className="h-2 w-px bg-ink" />
				</motion.div>
				<div className="flex h-3 overflow-hidden rounded-full ring-1 ring-white/70">
					{SCALE.map((s) => (
						<span
							key={s.grade}
							style={{ width: `${s.to - s.from}%` }}
							className={cn(
								"h-full border-r border-white/80 last:border-r-0",
								s.grade === grade
									? GRADE_STYLE[s.grade].bar
									: GRADE_STYLE[s.grade].soft,
							)}
						/>
					))}
				</div>
				<div className="mt-2 flex text-[12px]">
					{SCALE.map((s) => (
						<span
							key={s.grade}
							style={{ width: `${s.to - s.from}%` }}
							className="flex min-w-0 items-center gap-1"
						>
							<GradeMark grade={s.grade} className="size-3" />
							<span
								className={cn(
									"truncate",
									s.grade === grade ? "font-semibold text-ink" : "text-ink-2",
								)}
							>
								{s.grade}
							</span>
						</span>
					))}
				</div>
			</div>
		</figure>
	);
}
