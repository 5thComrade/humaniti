import {
	BANDS,
	CAPS,
	type Cap,
	GRADES,
	type Grade,
	type ItemId,
	MIN_ITEMS_TO_GRADE,
	RUBRIC,
} from "./rubric";

/** One item's score. null = not applicable or no evidence. */
export type ItemScore = { id: ItemId; score: number | null };

export type ItemShare = {
	id: ItemId;
	score: number;
	/** This item's share of the kept weight, in percent (R8.1). */
	sharePct: number;
};

export type GradeResult =
	| {
			outcome: "ungradable";
			reason: "not_a_class" | "not_enough_evidence";
			keptCount: number;
	  }
	| {
			outcome: "graded";
			score: number;
			grade: Grade;
			/** The grade before caps. Equal to grade when no cap applied. */
			uncappedGrade: Grade;
			/** Caps that lowered the grade (R8.6). */
			caps: Cap[];
			shares: ItemShare[];
	  };

export function bandFor(score: number): Grade {
	const band = BANDS.find((b) => score >= b.min);
	return band ? band.grade : "Poor";
}

const rank = (g: Grade) => GRADES.indexOf(g);

/**
 * Turns item scores into a grade (R8, R9). Pure: same scores, same grade.
 * Used by the Workflow and by the calibration script.
 */
export function grade(
	isClass: boolean,
	scores: readonly ItemScore[],
): GradeResult {
	const byId = new Map(scores.map((s) => [s.id, s.score]));
	const kept = RUBRIC.flatMap((item) => {
		const score = byId.get(item.id);
		return typeof score === "number" ? [{ item, score }] : [];
	});

	if (!isClass)
		return {
			outcome: "ungradable",
			reason: "not_a_class",
			keptCount: kept.length,
		};
	if (kept.length < MIN_ITEMS_TO_GRADE) {
		return {
			outcome: "ungradable",
			reason: "not_enough_evidence",
			keptCount: kept.length,
		};
	}

	const totalWeight = kept.reduce((sum, k) => sum + k.item.weight, 0);
	const mean =
		kept.reduce((sum, k) => sum + k.item.weight * k.score, 0) / totalWeight;
	const score = Math.round(((mean - 1) / 4) * 100);
	const uncappedGrade = bandFor(score);

	// Keep only caps that hit and sit below the uncapped grade. The lowest one wins.
	const caps = CAPS.filter(
		(cap) =>
			byId.get(cap.itemId) === cap.whenScore &&
			rank(cap.maxGrade) < rank(uncappedGrade),
	);
	const cappedGrade = caps.reduce<Grade>(
		(g, cap) => (rank(cap.maxGrade) < rank(g) ? cap.maxGrade : g),
		uncappedGrade,
	);

	return {
		outcome: "graded",
		score,
		grade: cappedGrade,
		uncappedGrade,
		caps,
		shares: kept.map((k) => ({
			id: k.item.id,
			score: k.score,
			sharePct: (k.item.weight / totalWeight) * 100,
		})),
	};
}
