import type { ResultItem } from "#/grading/result";
import type { Evidence } from "#/grading/sanitize";
import { cn } from "#/lib/cn";

const TAG_STYLE: Record<Evidence["tag"], string> = {
	said: "bg-accent-soft text-accent-strong",
	translated: "bg-good-soft text-good",
	seen: "bg-ground text-ink-2 ring-1 ring-line",
};

function ScoreCell({ item }: { item: ResultItem }) {
	if (item.status === "not_applicable")
		return <span className="text-ink-2">N/A</span>;
	if (item.status === "no_evidence")
		return <span className="text-ink-2">No evidence</span>;
	const tone =
		(item.score ?? 0) >= 4
			? "text-excellent"
			: (item.score ?? 0) <= 2
				? "text-poor"
				: "text-average";
	return (
		<span className={cn("tabular font-mono font-semibold", tone)}>
			{item.score}
			<span className="font-normal text-ink-2">/5</span>
		</span>
	);
}

/** Each item's score, weight, reason and evidence with tags (R11.7). */
export function RubricTable({ items }: { items: ResultItem[] }) {
	return (
		<section
			aria-labelledby="rubric-table-title"
			className="rounded-2xl border border-line bg-surface shadow-card"
		>
			<h2
				id="rubric-table-title"
				className="px-5 pt-5 text-[18px] leading-[26px] font-semibold"
			>
				Rubric
			</h2>
			<ul className="mt-2">
				{items.map((item) => (
					<li
						key={item.id}
						className="border-t border-line px-5 py-4 first:border-t-0"
					>
						<div className="flex items-baseline gap-3">
							<p className="min-w-0 flex-1 font-medium text-ink">
								{item.label}
							</p>
							<span className="tabular font-mono text-[13px] text-ink-2">
								weight {item.weight}
							</span>
							<span className="w-24 text-right">
								<ScoreCell item={item} />
							</span>
						</div>
						<p className="mt-1 text-[14px] text-ink-2">
							{item.status === "not_applicable"
								? item.notApplicableReason
								: item.reason}
						</p>
						{item.evidence.length > 0 && (
							<ul className="mt-2 flex flex-col gap-1.5">
								{item.evidence.map((e) => (
									<li
										key={`${e.sec}-${e.text}`}
										className="flex items-start gap-2 text-[14px]"
									>
										<span className="tabular w-14 shrink-0 font-mono text-ink">
											{e.time}
										</span>
										<span
											className={cn(
												"mt-0.5 shrink-0 rounded-full px-2 py-px text-[12px] font-medium",
												TAG_STYLE[e.tag],
											)}
										>
											{e.tag}
										</span>
										<span className="text-ink">{e.text}</span>
									</li>
								))}
							</ul>
						)}
					</li>
				))}
			</ul>
		</section>
	);
}
