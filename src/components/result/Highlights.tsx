import { TargetIcon, ThumbsUpIcon } from "@animateicons/react/lucide";
import type { AnimatedIcon } from "#/components/ui/icon";
import { rubricItem } from "#/grading/rubric";
import type { Highlight } from "#/grading/sanitize";
import { cn } from "#/lib/cn";
import { Timestamp } from "./Timestamp";

function Column({
	title,
	items,
	Icon,
	tone,
	empty,
}: {
	title: string;
	items: Highlight[];
	Icon: AnimatedIcon;
	tone: string;
	empty: string;
}) {
	return (
		<div className="p-5">
			<h3 className="flex items-center gap-2 font-semibold text-ink">
				<span
					className={cn(
						"inline-flex size-7 items-center justify-center rounded-lg",
						tone,
					)}
				>
					<Icon size={15} aria-hidden className="inline-flex" />
				</span>
				{title}
			</h3>
			{items.length === 0 ? (
				<p className="mt-3 text-[14px] text-ink-2">{empty}</p>
			) : (
				<ol className="mt-3 flex flex-col gap-3">
					{items.map((h) => (
						<li
							key={`${h.itemId}-${h.evidence.sec}`}
							className="text-[14px] leading-[22px]"
						>
							<p className="flex items-baseline gap-2">
								<Timestamp
									sec={h.evidence.sec}
									time={h.evidence.time}
									itemId={h.itemId}
								/>
								<span className="text-[13px] font-medium text-ink-2">
									{rubricItem(h.itemId).label}
								</span>
							</p>
							<p className="text-ink">{h.evidence.text}</p>
						</li>
					))}
				</ol>
			)}
		</div>
	);
}

/** Top 3 strengths and top 3 fixes, each at its moment (R6.12). */
export function Highlights({
	strengths,
	fixes,
}: {
	strengths: Highlight[];
	fixes: Highlight[];
}) {
	return (
		<section
			aria-label="Strengths and fixes"
			className="grid divide-y divide-line rounded-2xl border border-line bg-surface shadow-card sm:grid-cols-2 sm:divide-x sm:divide-y-0"
		>
			<Column
				title="What went well"
				items={strengths}
				Icon={ThumbsUpIcon}
				tone="bg-excellent-soft text-excellent"
				empty="No clear strengths were found."
			/>
			<Column
				title="What to improve"
				items={fixes}
				Icon={TargetIcon}
				tone="bg-poor-soft text-poor"
				empty="No clear fixes were found."
			/>
		</section>
	);
}
