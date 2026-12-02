import { describe, expect, it } from "vitest";
import { type AiOutput, aiJsonSchema } from "../src/grading/ai-schema";
import { ITEM_IDS } from "../src/grading/rubric";
import { InvalidAiOutputError, sanitize } from "../src/grading/sanitize";
import { formatTime, parseTime } from "../src/grading/time";

const TEN_MIN = 600;
const seen = (time: string) => ({
	time,
	tag: "seen" as const,
	text: "Something seen",
});

/** A valid AI answer: every item scores 4 with one piece of evidence at 5:00. */
function answer(change: (a: AiOutput) => void = () => {}): string {
	const a: AiOutput = {
		isClass: true,
		notClassEvidence: null,
		teacher: { identified: true, evidence: seen("0:30") },
		summary: "A warm class.",
		items: ITEM_IDS.map((id) => ({
			id,
			score: 4,
			notApplicableReason: null,
			reason: "Fine.",
			evidence: [seen("5:00")],
		})),
		strengths: [{ itemId: "names", evidence: seen("3:00") }],
		fixes: [{ itemId: "homework", evidence: seen("99:00") }],
	};
	change(a);
	return JSON.stringify(a);
}

const item = (a: AiOutput, id: string) => {
	const found = a.items.find((i) => i.id === id);
	if (!found) throw new Error(`no item ${id}`);
	return found;
};

describe("sanitize", () => {
	it("accepts a valid answer", () => {
		const out = sanitize(answer(), TEN_MIN);
		expect(out.items.map((i) => i.status)).toEqual(
			ITEM_IDS.map(() => "scored"),
		);
		expect(out.items[0].evidence[0]).toMatchObject({ sec: 300, time: "5:00" });
	});

	it("fails on text that is not JSON", () => {
		expect(() => sanitize("Sorry, I can't", TEN_MIN)).toThrow(
			InvalidAiOutputError,
		);
	});

	it("fails when an item that must be scored is not applicable", () => {
		const raw = answer((a) => {
			item(a, "homework").score = null;
		});
		expect(() => sanitize(raw, TEN_MIN)).toThrow(InvalidAiOutputError);
	});

	it("fails when an item is repeated", () => {
		const raw = answer((a) => {
			a.items[1] = { ...a.items[0] };
		});
		expect(() => sanitize(raw, TEN_MIN)).toThrow(InvalidAiOutputError);
	});

	it("keeps an allowed not-applicable item with its reason", () => {
		const raw = answer((a) => {
			Object.assign(item(a, "new_joiner_intro"), {
				score: null,
				notApplicableReason: "No new joiners.",
			});
		});
		const out = sanitize(raw, TEN_MIN).items.find(
			(i) => i.id === "new_joiner_intro",
		);
		expect(out).toMatchObject({
			status: "not_applicable",
			score: null,
			notApplicableReason: "No new joiners.",
		});
	});

	it("drops evidence past the end or with a bad time", () => {
		const raw = answer((a) => {
			item(a, "names").evidence = [seen("2:00"), seen("10:01"), seen("abc")];
		});
		const out = sanitize(raw, TEN_MIN).items.find((i) => i.id === "names");
		expect(out?.evidence.map((e) => e.time)).toEqual(["2:00"]);
	});

	it("drops a score when no evidence is left", () => {
		const raw = answer((a) => {
			item(a, "names").evidence = [seen("20:00")];
		});
		const out = sanitize(raw, TEN_MIN).items.find((i) => i.id === "names");
		expect(out).toMatchObject({ status: "no_evidence", score: null });
	});

	it("drops a strength or fix with a time past the end", () => {
		const out = sanitize(answer(), TEN_MIN);
		expect(out.strengths).toHaveLength(1);
		expect(out.fixes).toHaveLength(0);
	});

	it("marks camera and face not applicable when the teacher is unknown", () => {
		const raw = answer((a) => {
			a.teacher = { identified: false, evidence: null };
		});
		const out = sanitize(raw, TEN_MIN);
		const status = (id: string) => out.items.find((i) => i.id === id)?.status;
		expect([
			status("teacher_camera"),
			status("face_light"),
			status("names"),
		]).toEqual(["not_applicable", "not_applicable", "scored"]);
	});
});

describe("time", () => {
	it("parses and formats video times", () => {
		expect(
			["0:05", "12:40", "75:10", "1:02:05", "12:60", "1:2:03", ""].map(
				parseTime,
			),
		).toEqual([5, 760, 4510, 3725, null, null, null]);
		expect([5, 760, 3725].map(formatTime)).toEqual([
			"0:05",
			"12:40",
			"1:02:05",
		]);
	});
});

describe("Gemini JSON Schema", () => {
	it("uses only keys the Gemini API supports", () => {
		const allowed = new Set([
			"$id",
			"$defs",
			"$ref",
			"$anchor",
			"type",
			"format",
			"title",
			"description",
			"enum",
			"items",
			"prefixItems",
			"minItems",
			"maxItems",
			"minimum",
			"maximum",
			"anyOf",
			"oneOf",
			"properties",
			"additionalProperties",
			"required",
			"propertyOrdering",
		]);
		const bad: string[] = [];
		const walk = (node: unknown, inMap = false) => {
			if (Array.isArray(node)) {
				for (const n of node) walk(n);
				return;
			}
			if (!node || typeof node !== "object") return;
			for (const [key, value] of Object.entries(node)) {
				if (inMap) walk(value);
				else {
					if (!allowed.has(key)) bad.push(key);
					walk(value, key === "properties" || key === "$defs");
				}
			}
		};
		walk(aiJsonSchema);
		expect(bad).toEqual([]);
	});
});
