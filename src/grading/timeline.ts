import type { ItemId } from "./rubric";
import type { CleanItem } from "./sanitize";

export type TimelinePoint = {
	sec: number;
	itemId: ItemId;
	kind: "good" | "needs_work" | "neutral";
};

function kindFor(score: number): TimelinePoint["kind"] {
	if (score >= 4) return "good";
	if (score <= 2) return "needs_work";
	return "neutral";
}

/** One point per evidence time of a scored item, in time order (R12.3). */
export function buildTimeline(items: readonly CleanItem[]): TimelinePoint[] {
	return items
		.flatMap((item) => {
			if (item.status !== "scored" || item.score === null) return [];
			const kind = kindFor(item.score);
			return item.evidence.map((e) => ({ sec: e.sec, itemId: item.id, kind }));
		})
		.sort((a, b) => a.sec - b.sec);
}
