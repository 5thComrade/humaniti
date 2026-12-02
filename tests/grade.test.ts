import { describe, expect, it } from "vitest";
import { bandFor, grade, type ItemScore } from "../src/grading/grade";
import { ITEM_IDS, type ItemId, RUBRIC } from "../src/grading/rubric";

/** Every item at `base`, with some items changed. */
function scores(
	base: number | null,
	changes: Partial<Record<ItemId, number | null>> = {},
): ItemScore[] {
	return ITEM_IDS.map((id) => ({
		id,
		score: id in changes ? (changes[id] ?? null) : base,
	}));
}

describe("rubric", () => {
	it("weights add up to 100", () => {
		expect(RUBRIC.reduce((sum, i) => sum + i.weight, 0)).toBe(100);
	});
});

describe("grade", () => {
	it("maps all 5s to 100 and all 1s to 0", () => {
		expect(grade(true, scores(5))).toMatchObject({
			outcome: "graded",
			score: 100,
			grade: "Excellent",
		});
		expect(grade(true, scores(1))).toMatchObject({
			outcome: "graded",
			score: 0,
			grade: "Poor",
		});
	});

	it("drops not-applicable items and rescales the other weights", () => {
		// Kept weight 92. (82 x 5 + 10 x 1) / 92 = 4.565 -> 89.
		const result = grade(
			true,
			scores(5, { new_joiner_intro: null, homework: 1 }),
		);
		expect(result).toMatchObject({ outcome: "graded", score: 89 });
		if (result.outcome !== "graded") return;
		const total = result.shares.reduce((sum, s) => sum + s.sharePct, 0);
		expect(total).toBeCloseTo(100);
		expect(
			result.shares.find((s) => s.id === "new_joiner_intro"),
		).toBeUndefined();
	});

	it("puts band edges in the right grade", () => {
		expect([44, 45, 64, 65, 84, 85].map(bandFor)).toEqual([
			"Poor",
			"Average",
			"Average",
			"Good",
			"Good",
			"Excellent",
		]);
	});

	it("caps the grade at Average when the teacher camera scores 1", () => {
		// (94 x 5 + 6 x 1) / 100 = 4.76 -> 94, Excellent before the cap.
		const result = grade(true, scores(5, { teacher_camera: 1 }));
		expect(result).toMatchObject({
			score: 94,
			uncappedGrade: "Excellent",
			grade: "Average",
		});
		if (result.outcome === "graded")
			expect(result.caps.map((c) => c.itemId)).toEqual(["teacher_camera"]);
	});

	it("caps the grade at Average when rapport scores 1", () => {
		// (80 x 5 + 20 x 1) / 100 = 4.2 -> 80, Good before the cap.
		const result = grade(true, scores(5, { rapport_intro: 1 }));
		expect(result).toMatchObject({
			score: 80,
			uncappedGrade: "Good",
			grade: "Average",
		});
		if (result.outcome === "graded")
			expect(result.caps.map((c) => c.itemId)).toEqual(["rapport_intro"]);
	});

	it("names no cap when the grade is already Average or lower", () => {
		const result = grade(true, scores(2, { rapport_intro: 1 }));
		expect(result).toMatchObject({ grade: "Poor", caps: [] });
	});

	it("refuses to grade with fewer than 6 scored items", () => {
		const five = ITEM_IDS.map((id, i) => ({ id, score: i < 5 ? 5 : null }));
		expect(grade(true, five)).toEqual({
			outcome: "ungradable",
			reason: "not_enough_evidence",
			keptCount: 5,
		});
	});

	it("refuses to grade a video that is not a class", () => {
		expect(grade(false, scores(5))).toMatchObject({
			outcome: "ungradable",
			reason: "not_a_class",
		});
	});
});
