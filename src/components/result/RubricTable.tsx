import { useIconHover } from "@animateicons/react";
import { ChevronDownIcon } from "@animateicons/react/lucide";
import { useEffect, useRef, useState } from "react";
import type { ResultItem } from "#/grading/result";
import type { ItemId } from "#/grading/rubric";
import { cn } from "#/lib/cn";
import { EvidenceLine } from "./Evidence";
import { usePlayer } from "./player-context";
import { ScoreMeter } from "./ScoreMeter";

/** Two groups, so the teaching items read apart from the setup items. */
const GROUPS: { title: string; ids: readonly ItemId[] }[] = [
	{
		title: "Teaching",
		ids: [
			"energy_warmth",
			"rapport_intro",
			"names",
			"include_all",
			"new_joiner_intro",
			"homework",
			"conclusion",
		],
	},
	{
		title: "Camera and setup",
		ids: [
			"teacher_camera",
			"face_light",
			"screen_share",
			"av_clarity",
			"background",
		],
	},
];

function StatusText({ item }: { item: ResultItem }) {
	if (item.status === "not_applicable")
		return <span className="text-[13px] text-ink-2">Not applicable</span>;
	if (item.status === "no_evidence")
		return (
			<span className="text-[13px] text-ink-2">No evidence, not counted</span>
		);
	return <ScoreMeter score={item.score ?? 0} />;
}

function RowHead({ item }: { item: ResultItem }) {
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
			<p className="min-w-0 flex-1 font-medium text-ink">
				{item.label}
				<span className="tabular ml-2 font-mono text-[12px] font-normal text-ink-2">
					{item.sharePct !== null
						? `${Math.round(item.sharePct)}% of grade`
						: `weight ${item.weight}`}
				</span>
			</p>
			<StatusText item={item} />
		</div>
	);
}

/** Opens the row and flashes it when a chart or timestamp points at it (DESIGN.md, motion). */
function useFocusFlash(id: ItemId) {
	const { focused } = usePlayer();
	const details = useRef<HTMLDetailsElement>(null);
	const [flash, setFlash] = useState(false);
	useEffect(() => {
		if (focused?.id !== id) return;
		if (details.current) details.current.open = true;
		setFlash(true);
		const timer = setTimeout(() => setFlash(false), 900);
		return () => clearTimeout(timer);
	}, [focused, id]);
	return { details, flash };
}

/** A row that opens to show its moments. The chevron animates when the row is hovered (ui.md). */
function Row({ item }: { item: ResultItem }) {
	const { ref, triggerProps } = useIconHover();
	const { details, flash } = useFocusFlash(item.id);
	const reason =
		item.status === "not_applicable" ? item.notApplicableReason : item.reason;
	const rowClass = cn(
		"scroll-mt-6 transition-colors duration-500",
		flash && "bg-accent-soft",
	);

	if (item.evidence.length === 0) {
		return (
			<li id={`item-${item.id}`} className={cn(rowClass, "px-5 py-3.5")}>
				<RowHead item={item} />
				<p className="mt-1 text-[14px] leading-[22px] text-ink-2">{reason}</p>
			</li>
		);
	}

	const moments = `${item.evidence.length} moment${item.evidence.length === 1 ? "" : "s"}`;
	return (
		<li id={`item-${item.id}`} className={rowClass}>
			<details ref={details} className="group">
				<summary
					{...triggerProps}
					className="block list-none px-5 py-3.5 transition-colors hover:bg-ground/70 [&::-webkit-details-marker]:hidden"
				>
					<RowHead item={item} />
					<div className="mt-1 flex items-start gap-3">
						<p className="min-w-0 flex-1 text-[14px] leading-[22px] text-ink-2">
							{reason}
						</p>
						<span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-accent">
							<span className="group-open:hidden">Show {moments}</span>
							<span className="hidden group-open:inline">Hide</span>
							<ChevronDownIcon
								ref={ref}
								size={15}
								aria-hidden
								className="inline-flex transition-transform duration-200 group-open:rotate-180"
							/>
						</span>
					</div>
				</summary>
				<ul className="flex flex-col gap-2 px-5 pt-1 pb-4">
					{item.evidence.map((e) => (
						<EvidenceLine
							key={`${e.sec}-${e.text}`}
							evidence={e}
							itemId={item.id}
						/>
					))}
				</ul>
			</details>
		</li>
	);
}

/** Each item's score, share of the grade, reason, and the moments behind it (R11.7). */
export function RubricTable({ items }: { items: ResultItem[] }) {
	const byId = new Map(items.map((i) => [i.id, i]));
	return (
		<section
			aria-labelledby="rubric-table-title"
			className="rounded-2xl border border-line bg-surface shadow-card"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-2">
				<h2
					id="rubric-table-title"
					className="text-[18px] leading-[26px] font-semibold"
				>
					Score by item
				</h2>
				<p className="text-[13px] text-ink-2">
					Open a row to see the moments behind it
				</p>
			</div>
			{GROUPS.map((group) => (
				<div key={group.title}>
					<h3 className="border-y border-line bg-ground/60 px-5 py-1.5 text-[13px] font-semibold text-ink-2">
						{group.title}
					</h3>
					<ul className="divide-y divide-line">
						{group.ids.map((id) => {
							const item = byId.get(id);
							return item ? <Row key={id} item={item} /> : null;
						})}
					</ul>
				</div>
			))}
		</section>
	);
}
