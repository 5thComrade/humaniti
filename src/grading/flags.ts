import { FLAG_MAX_SCORE, type ItemId, rubricItem } from "./rubric";
import type { CleanItem } from "./sanitize";

export type QualityFlag = {
	flag: string;
	itemId: ItemId;
	/** Evidence times in seconds (R17.3). */
	times: number[];
};

/** Flags come from item scores, set by code. They never change the grade (R17). */
export function buildFlags(items: readonly CleanItem[]): QualityFlag[] {
	return items.flatMap((item) => {
		const flag = rubricItem(item.id).flag;
		if (!flag || item.status !== "scored" || item.score === null) return [];
		if (item.score > FLAG_MAX_SCORE) return [];
		return [{ flag, itemId: item.id, times: item.evidence.map((e) => e.sec) }];
	});
}
