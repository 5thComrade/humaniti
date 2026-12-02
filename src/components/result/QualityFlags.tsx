import { CircleCheckIcon, TriangleAlertIcon } from "@animateicons/react/lucide";
import type { QualityFlag } from "#/grading/flags";
import { formatTime } from "#/grading/time";
import { Timestamp } from "./Timestamp";

/** Known quality issues, set by code from item scores (R17). They never change the grade. */
export function QualityFlags({ flags }: { flags: QualityFlag[] }) {
	if (flags.length === 0) {
		return (
			<p className="mt-4 inline-flex items-center gap-2 rounded-full bg-excellent-soft py-1 pr-3 pl-2 text-[13px] font-medium text-ink">
				<CircleCheckIcon
					size={15}
					aria-hidden
					className="inline-flex text-excellent"
				/>
				No quality issues found
			</p>
		);
	}
	return (
		<section aria-label="Quality flags" className="mt-4">
			<ul className="flex flex-col gap-2">
				{flags.map((f) => (
					<li
						key={f.flag}
						className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-poor-soft px-3 py-2 text-[14px]"
					>
						<TriangleAlertIcon
							size={15}
							aria-hidden
							className="inline-flex shrink-0 text-poor"
						/>
						<span className="font-medium text-ink">{f.flag}</span>
						<span className="flex flex-wrap gap-x-2 text-[13px]">
							{f.times.slice(0, 4).map((sec) => (
								<Timestamp
									key={sec}
									sec={sec}
									time={formatTime(sec)}
									itemId={f.itemId}
								/>
							))}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
