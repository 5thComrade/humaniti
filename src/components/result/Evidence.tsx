import type { Evidence as EvidenceType } from "#/grading/sanitize";
import { cn } from "#/lib/cn";

const TAG_STYLE: Record<EvidenceType["tag"], string> = {
	said: "bg-accent-soft text-accent-strong",
	translated: "bg-good-soft text-good",
	seen: "bg-ground text-ink-2 ring-1 ring-line",
};

/** One moment: time, how we know (said, translated, seen), and what happened (R6.5, R6.6). */
export function EvidenceLine({ evidence }: { evidence: EvidenceType }) {
	return (
		<li className="grid grid-cols-[3.5rem_auto_1fr] items-baseline gap-x-2.5 text-[14px] leading-[22px]">
			<span className="tabular font-mono font-medium text-ink">
				{evidence.time}
			</span>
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
