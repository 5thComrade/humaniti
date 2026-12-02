import { buildFlags, type QualityFlag } from "./flags";
import { type GradeResult, grade } from "./grade";
import { aiCost, type TokenCounts } from "./pricing";
import {
	type Cap,
	type Grade,
	type ItemId,
	RUBRIC,
	RUBRIC_VERSION,
} from "./rubric";
import type { CleanOutput, Evidence, Highlight } from "./sanitize";
import { buildTimeline, type TimelinePoint } from "./timeline";

/** One row of the rubric table. sharePct is null for dropped items. */
export type ResultItem = {
	id: ItemId;
	label: string;
	weight: number;
	status: "scored" | "not_applicable" | "no_evidence";
	score: number | null;
	sharePct: number | null;
	reason: string;
	notApplicableReason: string | null;
	evidence: Evidence[];
};

/** result.json (design section 13). */
export type Result = {
	outcome: "graded" | "ungradable";
	ungradableReason: "not_a_class" | "not_enough_evidence" | null;
	grade: Grade | null;
	score: number | null;
	uncappedGrade: Grade | null;
	caps: Cap[];
	summary: string;
	teacherIdentified: boolean;
	teacherEvidence: Evidence | null;
	notClassEvidence: Evidence | null;
	items: ResultItem[];
	flags: QualityFlag[];
	strengths: Highlight[];
	fixes: Highlight[];
	timeline: TimelinePoint[];
	meta: {
		model: string;
		rubricVersion: string;
		promptVersion: string;
		tokens: TokenCounts;
		costUsd: number | null;
		priceFrom: string | null;
		createdAt: string;
	};
};

/** Puts the cleaned AI answer and the code-made grade together. Pure. */
export function buildResult(
	clean: CleanOutput,
	meta: { model: string; promptVersion: string; tokens: TokenCounts; at: Date },
): Result {
	const graded: GradeResult = grade(
		clean.isClass,
		clean.items.map((i) => ({ id: i.id, score: i.score })),
	);
	const shares = new Map(
		graded.outcome === "graded"
			? graded.shares.map((s) => [s.id, s.sharePct])
			: [],
	);
	const cost = aiCost(meta.model, meta.tokens, meta.at);

	return {
		outcome: graded.outcome,
		ungradableReason: graded.outcome === "ungradable" ? graded.reason : null,
		grade: graded.outcome === "graded" ? graded.grade : null,
		score: graded.outcome === "graded" ? graded.score : null,
		uncappedGrade: graded.outcome === "graded" ? graded.uncappedGrade : null,
		caps: graded.outcome === "graded" ? graded.caps : [],
		summary: clean.summary,
		teacherIdentified: clean.teacherIdentified,
		teacherEvidence: clean.teacherEvidence,
		notClassEvidence: clean.notClassEvidence,
		items: clean.items.map((item) => {
			const rubric = RUBRIC.find((r) => r.id === item.id);
			return {
				...item,
				label: rubric?.label ?? item.id,
				weight: rubric?.weight ?? 0,
				sharePct: shares.get(item.id) ?? null,
			};
		}),
		flags: buildFlags(clean.items),
		strengths: clean.strengths,
		fixes: clean.fixes,
		timeline: buildTimeline(clean.items),
		meta: {
			model: meta.model,
			rubricVersion: RUBRIC_VERSION,
			promptVersion: meta.promptVersion,
			tokens: meta.tokens,
			costUsd: cost?.usd ?? null,
			priceFrom: cost?.priceFrom ?? null,
			createdAt: meta.at.toISOString(),
		},
	};
}
