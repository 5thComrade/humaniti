import { cn } from "#/lib/cn";

/** Tone for a 1 to 5 score. The number is always shown too, so color is never the only signal. */
export function scoreTone(score: number) {
	if (score >= 4) return { bar: "bg-excellent", text: "text-excellent" };
	if (score <= 2) return { bar: "bg-poor", text: "text-poor" };
	return { bar: "bg-average", text: "text-average-ink" };
}

/** Five segments, filled up to the score, with "3/5" beside them. */
export function ScoreMeter({ score }: { score: number }) {
	const tone = scoreTone(score);
	return (
		<span className="inline-flex items-center gap-2.5">
			<span aria-hidden="true" className="flex gap-[3px]">
				{[1, 2, 3, 4, 5].map((n) => (
					<span
						key={n}
						className={cn(
							"h-2 w-4 rounded-[3px]",
							n <= score ? tone.bar : "bg-line",
						)}
					/>
				))}
			</span>
			<span
				className={cn(
					"tabular w-7 font-mono text-[14px] font-semibold",
					tone.text,
				)}
			>
				{score}
				<span className="font-normal text-ink-2">/5</span>
			</span>
		</span>
	);
}
