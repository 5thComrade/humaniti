import type { Result } from "#/grading/result";
import { rubricItem } from "#/grading/rubric";
import { formatTime } from "#/grading/time";
import type { TimelinePoint } from "#/grading/timeline";
import { cn } from "#/lib/cn";
import { usePlayer } from "./player-context";

const KIND = {
	good: { label: "Good moment", shape: "M8 3l6 9H2z", fill: "fill-excellent" },
	needs_work: {
		label: "Needs work",
		shape: "M2 4h12L8 13z",
		fill: "fill-poor",
	},
	neutral: {
		label: "Neutral",
		shape: "M8 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7z",
		fill: "fill-ink-3",
	},
} as const;

function Mark({
	kind,
	className,
}: {
	kind: TimelinePoint["kind"];
	className?: string;
}) {
	return (
		<svg
			viewBox="0 0 16 16"
			aria-hidden="true"
			className={cn("size-4", KIND[kind].fill, className)}
		>
			<path d={KIND[kind].shape} />
		</svg>
	);
}

/**
 * The proof strip: the class as one line, every claim a marker at its moment (R12.3).
 * Markers are buttons: they jump the video there and light up the rubric row (R12.4).
 * Shapes differ by kind, so color is never the only signal (R12.5).
 */
export function ClassTimeline({
	result,
	durationSec,
}: {
	result: Result;
	durationSec: number;
}) {
	const { seek, focusItem, playable } = usePlayer();
	const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * durationSec));
	const pct = (sec: number) =>
		`${Math.min(100, Math.max(0, (sec / Math.max(durationSec, 1)) * 100))}%`;

	return (
		<figure className="mt-4">
			<figcaption className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2">
				<span className="font-medium text-ink">Moments in the class</span>
				<span className="flex gap-3">
					{(["good", "needs_work", "neutral"] as const).map((k) => (
						<span key={k} className="inline-flex items-center gap-1">
							<Mark kind={k} className="size-3" />
							{KIND[k].label}
						</span>
					))}
				</span>
			</figcaption>
			<div className="relative mt-3 h-9">
				<span
					aria-hidden="true"
					className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line"
				/>
				<ul aria-label={`${result.timeline.length} moments in the class`}>
					{result.timeline.map((p) => {
						const label = `${formatTime(p.sec)}, ${rubricItem(p.itemId).label}, ${KIND[p.kind].label.toLowerCase()}`;
						return (
							<li
								key={`${p.itemId}-${p.sec}`}
								className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
								style={{ left: pct(p.sec) }}
							>
								<button
									type="button"
									aria-label={playable ? `Play from ${label}` : label}
									title={label}
									disabled={!playable}
									onClick={() => {
										seek(p.sec);
										focusItem(p.itemId);
									}}
									className="group inline-flex size-8 items-center justify-center rounded-full transition-transform hover:scale-125 focus-visible:scale-125 disabled:hover:scale-100"
								>
									<Mark
										kind={p.kind}
										className="drop-shadow-[0_1px_1px_oklch(0.22_0.02_260/0.25)]"
									/>
								</button>
							</li>
						);
					})}
				</ul>
			</div>
			<div
				aria-hidden="true"
				className="relative mt-1 h-4 text-[11px] text-ink-2"
			>
				{ticks.map((t, i) => (
					<span
						key={t}
						className={cn(
							"tabular absolute font-mono",
							i === 0
								? "left-0"
								: i === ticks.length - 1
									? "right-0"
									: "-translate-x-1/2",
						)}
						style={i > 0 && i < ticks.length - 1 ? { left: pct(t) } : undefined}
					>
						{formatTime(t)}
					</span>
				))}
			</div>
		</figure>
	);
}
