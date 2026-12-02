import type { ItemId } from "#/grading/rubric";
import { cn } from "#/lib/cn";
import { usePlayer } from "./player-context";

/** A time that jumps the video there when clicked (R11.5). Plain text when the video can't play. */
export function Timestamp({
	sec,
	time,
	itemId,
	className,
}: {
	sec: number;
	time: string;
	itemId?: ItemId;
	className?: string;
}) {
	const { playable, seek, focusItem } = usePlayer();
	const base = "tabular font-mono font-medium";
	if (!playable)
		return <span className={cn(base, "text-ink", className)}>{time}</span>;
	return (
		<button
			type="button"
			aria-label={`Play from ${time}`}
			onClick={(e) => {
				e.stopPropagation();
				seek(sec);
				if (itemId) focusItem(itemId);
			}}
			className={cn(
				base,
				"-mx-1 rounded px-1 text-accent underline decoration-accent/30 underline-offset-[3px] transition-colors hover:bg-accent-soft hover:decoration-accent",
				className,
			)}
		>
			{time}
		</button>
	);
}
