import { motion } from "motion/react";
import { GRADE_STYLE, GradeMark } from "#/components/ui/GradeMark";
import type { Result } from "#/grading/result";
import { rubricItem } from "#/grading/rubric";
import { cn } from "#/lib/cn";

/** Grade, score out of 100, one-line summary, and any cap that lowered it (R11.2, R8.6, R9). */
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
					{notClass && result.notClassEvidence
						? `At ${result.notClassEvidence.time}: ${result.notClassEvidence.text}`
						: "The AI found evidence for fewer than 6 rubric items. The items it found are listed below."}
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
			className={cn(
				"rounded-2xl border border-white/60 p-6 shadow-card",
				style.soft,
			)}
		>
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<p className="text-[13px] font-medium text-ink-2">Grade</p>
					<p
						className={cn(
							"mt-1 flex items-center gap-2 text-[40px] leading-[44px] font-[650]",
							style.text,
						)}
					>
						<GradeMark grade={grade} className="size-7" />
						{grade}
					</p>
				</div>
				<p className="tabular font-mono text-ink">
					<span className="text-[32px] leading-none font-semibold">
						{result.score}
					</span>
					<span className="text-ink-2"> / 100</span>
				</p>
			</div>
			<p className="mt-4 max-w-[65ch] text-[16px] leading-[26px] text-ink">
				{result.summary}
			</p>
			{result.caps.length > 0 && (
				<p className="mt-3 text-[14px] text-ink-2">
					Capped at {grade} (the score alone gives {result.uncappedGrade}).{" "}
					{result.caps
						.map((c) => `${rubricItem(c.itemId).label}: ${c.reason}`)
						.join(" ")}
				</p>
			)}
		</motion.section>
	);
}
