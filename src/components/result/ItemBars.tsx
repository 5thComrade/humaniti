import type { ResultItem } from "#/grading/result";
import { cn } from "#/lib/cn";
import { scoreTone } from "./ScoreMeter";

/**
 * How each item moved the grade (R12.2). The track is the item's share of the grade.
 * The fill is the points it earned: a 5 fills it, a 1 earns nothing.
 */
export function ItemBars({ items }: { items: ResultItem[] }) {
	const rows = items
		.filter(
			(i) => i.status === "scored" && i.score !== null && i.sharePct !== null,
		)
		.map((i) => {
			const share = i.sharePct ?? 0;
			const earned = (share * ((i.score ?? 1) - 1)) / 4;
			return { item: i, share, earned, lost: share - earned };
		})
		.sort((a, b) => b.lost - a.lost);
	const widest = Math.max(...rows.map((r) => r.share), 1);
	const lostTotal = Math.round(rows.reduce((sum, r) => sum + r.lost, 0));

	return (
		<section
			aria-labelledby="item-bars-title"
			className="rounded-2xl border border-line bg-surface p-5 shadow-card"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-2">
				<h2
					id="item-bars-title"
					className="text-[18px] leading-[26px] font-semibold"
				>
					Where the points went
				</h2>
				<p className="text-[13px] text-ink-2">
					{lostTotal} of 100 points lost, biggest losses first
				</p>
			</div>
			<ul className="mt-4 flex flex-col gap-2.5">
				{rows.map(({ item, share, earned }) => (
					<li key={item.id}>
						<a
							href={`#item-${item.id}`}
							className="group grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 rounded-md no-underline sm:grid-cols-[13rem_1fr_auto]"
						>
							<span className="truncate text-[14px] text-ink group-hover:underline">
								{item.label}
							</span>
							<span
								aria-hidden="true"
								className="h-2.5 rounded-full bg-transparent"
							>
								<span
									className="relative block h-full rounded-full bg-line"
									style={{ width: `${(share / widest) * 100}%` }}
								>
									<span
										className={cn(
											"absolute inset-y-0 left-0 rounded-full",
											scoreTone(item.score ?? 1).bar,
										)}
										style={{ width: `${share ? (earned / share) * 100 : 0}%` }}
									/>
								</span>
							</span>
							<span className="tabular w-[5.5rem] text-right font-mono text-[13px] text-ink-2">
								<span className="font-semibold text-ink">
									{earned.toFixed(1)}
								</span>{" "}
								of {Math.round(share)}
							</span>
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}
