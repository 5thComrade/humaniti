import { type AiEvidence, AiOutputSchema } from "./ai-schema";
import { ITEM_IDS, type ItemId, rubricItem } from "./rubric";
import { formatTime, parseTime } from "./time";

export type Evidence = {
	sec: number;
	time: string;
	tag: AiEvidence["tag"];
	text: string;
};

export type CleanItem = {
	id: ItemId;
	status: "scored" | "not_applicable" | "no_evidence";
	score: number | null;
	reason: string;
	notApplicableReason: string | null;
	evidence: Evidence[];
};

export type Highlight = { itemId: ItemId; evidence: Evidence };

export type CleanOutput = {
	isClass: boolean;
	notClassEvidence: Evidence | null;
	teacherIdentified: boolean;
	teacherEvidence: Evidence | null;
	summary: string;
	/** In rubric order. */
	items: CleanItem[];
	strengths: Highlight[];
	fixes: Highlight[];
};

/** The AI answer broke a hard rule. The job fails (R5.6, R6.2). */
export class InvalidAiOutputError extends Error {
	readonly userMessage = "The AI answer was not valid";
	constructor(detail: string) {
		super(`Invalid AI output: ${detail}`);
		this.name = "InvalidAiOutputError";
	}
}

const TEACHER_ITEMS: readonly ItemId[] = ["teacher_camera", "face_light"];

/** Drops evidence with a bad time or a time past the end (R6.10). */
function cleanEvidence(
	e: AiEvidence | null,
	durationSec: number,
): Evidence | null {
	if (!e) return null;
	const sec = parseTime(e.time);
	if (sec === null || sec > durationSec) return null;
	return { sec, time: formatTime(sec), tag: e.tag, text: e.text.trim() };
}

function cleanList(list: AiEvidence[], durationSec: number): Evidence[] {
	return list
		.map((e) => cleanEvidence(e, durationSec))
		.filter((e): e is Evidence => e !== null)
		.sort((a, b) => a.sec - b.sec);
}

/**
 * Parses and cleans the raw AI text (design section 12).
 * Throws InvalidAiOutputError on a hard rule break. Same input, same output.
 */
export function sanitize(rawText: string, durationSec: number): CleanOutput {
	let json: unknown;
	try {
		json = JSON.parse(rawText);
	} catch {
		throw new InvalidAiOutputError("not JSON");
	}
	const parsed = AiOutputSchema.safeParse(json);
	if (!parsed.success)
		throw new InvalidAiOutputError("does not match the schema");
	const out = parsed.data;

	const items = ITEM_IDS.map((id): CleanItem => {
		const matches = out.items.filter((i) => i.id === id);
		if (matches.length !== 1)
			throw new InvalidAiOutputError(
				`item ${id} appears ${matches.length} times`,
			);
		const raw = matches[0];
		const rubric = rubricItem(id);

		if (raw.score === null && !rubric.notApplicableWhen) {
			throw new InvalidAiOutputError(`item ${id} may not be not applicable`);
		}

		// R7.9: no known teacher means no fair camera or face score.
		if (!out.teacher.identified && TEACHER_ITEMS.includes(id)) {
			return {
				id,
				status: "not_applicable",
				score: null,
				reason: raw.reason,
				notApplicableReason: "The teacher could not be identified.",
				evidence: [],
			};
		}

		if (raw.score === null) {
			return {
				id,
				status: "not_applicable",
				score: null,
				reason: raw.reason,
				notApplicableReason:
					raw.notApplicableReason ?? rubric.notApplicableWhen,
				evidence: cleanList(raw.evidence, durationSec),
			};
		}

		const evidence = cleanList(raw.evidence, durationSec);
		// R6.9: a score with no evidence left is dropped.
		if (evidence.length === 0) {
			return {
				id,
				status: "no_evidence",
				score: null,
				reason: raw.reason,
				notApplicableReason: null,
				evidence,
			};
		}
		return {
			id,
			status: "scored",
			score: raw.score,
			reason: raw.reason,
			notApplicableReason: null,
			evidence,
		};
	});

	const highlights = (list: typeof out.strengths): Highlight[] =>
		list.flatMap((h) => {
			const evidence = cleanEvidence(h.evidence, durationSec);
			return evidence ? [{ itemId: h.itemId, evidence }] : [];
		});

	return {
		isClass: out.isClass,
		notClassEvidence: cleanEvidence(out.notClassEvidence, durationSec),
		teacherIdentified: out.teacher.identified,
		teacherEvidence: cleanEvidence(out.teacher.evidence, durationSec),
		summary: out.summary.trim(),
		items,
		strengths: highlights(out.strengths),
		fixes: highlights(out.fixes),
	};
}
