import type { Grade } from "#/grading/rubric";
import { cn } from "#/lib/cn";

/** Color plus shape per grade, so color is never the only signal (DESIGN.md). */
export const GRADE_STYLE: Record<
	Grade,
	{ text: string; soft: string; fill: string; bar: string }
> = {
	Poor: {
		text: "text-poor",
		soft: "bg-poor-soft",
		fill: "fill-poor",
		bar: "bg-poor",
	},
	Average: {
		text: "text-average-ink",
		soft: "bg-average-soft",
		fill: "fill-average",
		bar: "bg-average",
	},
	Good: {
		text: "text-good",
		soft: "bg-good-soft",
		fill: "fill-good",
		bar: "bg-good",
	},
	Excellent: {
		text: "text-excellent",
		soft: "bg-excellent-soft",
		fill: "fill-excellent",
		bar: "bg-excellent",
	},
};

const SHAPES: Record<Grade, string> = {
	Poor: "M2 4h12L8 13z",
	Average: "M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3z",
	Good: "M8 3l6 9H2z",
	Excellent:
		"M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z",
};

export function GradeMark({
	grade,
	className,
}: {
	grade: Grade;
	className?: string;
}) {
	return (
		<svg
			viewBox="0 0 16 16"
			aria-hidden="true"
			className={cn("size-3.5 shrink-0", GRADE_STYLE[grade].fill, className)}
		>
			<path d={SHAPES[grade]} />
		</svg>
	);
}
