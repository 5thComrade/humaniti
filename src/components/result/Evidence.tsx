import type { ItemId } from "#/grading/rubric";
import type { Evidence as EvidenceType } from "#/grading/sanitize";
import { cn } from "#/lib/cn";
import { Timestamp } from "./Timestamp";

const TAG_STYLE: Record<EvidenceType["tag"], string> = {
	said: "bg-accent-soft text-accent-strong",
	translated: "bg-good-soft text-good",
	seen: "bg-ground text-ink-2 ring-1 ring-line",
};

/** One moment: time, how we know (said, translated, seen), and what happened (R6.5, R6.6). */
export function EvidenceLine({
	evidence,
	itemId,
}: {
	evidence: EvidenceType;
	itemId?: ItemId;
}) {
	return (
		<li className="grid grid-cols-[3.5rem_auto_1fr] items-baseline gap-x-2.5 text-[14px] leading-[22px]">
			<Timestamp sec={evidence.sec} time={evidence.time} itemId={itemId} />
			<span
				className={cn(
					"rounded-full px-2 text-[12px] leading-[20px] font-medium",
					TAG_STYLE[evidence.tag],
				)}
			>
				{evidence.tag}
			</span>
			<span className="text-ink">
				{evidence.tag === "seen" ? (
					evidence.text
				) : (
					<q className="italic">{evidence.text}</q>
				)}
			</span>
		</li>
	);
}
