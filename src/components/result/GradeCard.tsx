import { motion } from "motion/react";
import { GRADE_STYLE, GradeMark } from "#/components/ui/GradeMark";
import type { Result } from "#/grading/result";
import { rubricItem } from "#/grading/rubric";
import { cn } from "#/lib/cn";
import { GradeGauge } from "./GradeGauge";
import { QualityFlags } from "./QualityFlags";
import { Timestamp } from "./Timestamp";

/** Grade, score, gauge, summary, caps and quality flags (R11.2, R8.6, R12.1, R17, R9). */
export function GradeCard({ result }: { result: Result }) {
	if (result.outcome === "ungradable") {
		const notClass = result.ungradableReason === "not_a_class";
		return (
			<section
				aria-label="Grade"
				className="rounded-2xl border border-average/30 bg-average-soft p-6"
			>
				<h2 className="text-[22px] leading-[30px] font-semibold">
					{notClass
						? "Can't grade: this does not look like a class"
						: "Not enough evidence to grade"}
				</h2>
				<p className="mt-1 text-ink-2">
					{notClass && result.notClassEvidence ? (
						<>
							At{" "}
							<Timestamp
								sec={result.notClassEvidence.sec}
								time={result.notClassEvidence.time}
							/>
							: {result.notClassEvidence.text}
						</>
					) : (
						"The AI found evidence for fewer than 6 rubric items, so a grade would be a guess. The items it did find are listed below."
					)}
				</p>
			</section>
		);
	}

	const grade = result.grade ?? "Poor";
	const style = GRADE_STYLE[grade];
	return (
		<motion.section
			aria-label="Grade"
			initial={{ opacity: 0, y: 8 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
			className="rounded-2xl border border-line bg-surface p-6 shadow-card"
		>
			<div className="flex flex-wrap items-end justify-between gap-4">
				<p
					className={cn(
						"flex items-center gap-2.5 text-[40px] leading-[44px] font-[650]",
						style.text,
					)}
				>
					<span
						className={cn(
							"inline-flex size-11 items-center justify-center rounded-xl",
							style.soft,
						)}
					>
						<GradeMark grade={grade} className="size-6" />
					</span>
					{grade}
				</p>
				<p className="tabular font-mono text-ink">
					<span className="text-[32px] leading-none font-semibold">
						{result.score}
					</span>
					<span className="text-ink-2"> / 100</span>
				</p>
			</div>
			<GradeGauge score={result.score ?? 0} grade={grade} />
			<p className="mt-5 max-w-[65ch] text-[16px] leading-[26px] text-ink">
				{result.summary}
			</p>
			{result.caps.length > 0 && (
				<p className="mt-3 rounded-lg bg-average-soft px-3 py-2 text-[14px] text-ink">
					Capped at {grade}. The score alone gives {result.uncappedGrade}.{" "}
					{result.caps
						.map((c) => `${rubricItem(c.itemId).label}: ${c.reason}`)
						.join(" ")}
				</p>
			)}
			<QualityFlags flags={result.flags} />
		</motion.section>
	);
}
