import { z } from "zod";
import { ITEM_IDS } from "./rubric";

/**
 * The shape the AI must answer in (design section 11).
 * The same Zod schema parses the answer (R5.6) and makes the JSON Schema sent to Gemini.
 * Times stay plain strings here. Cleaning drops bad times instead of failing the job.
 */
const EvidenceSchema = z.object({
	time: z.string().describe('Time in the video, "mm:ss" or "h:mm:ss".'),
	tag: z
		.enum(["said", "translated", "seen"])
		.describe(
			"said = English quote. translated = quote translated into English. seen = what was seen.",
		),
	text: z
		.string()
		.min(1)
		.describe("Short English text. No children's surnames."),
});

const ItemSchema = z.object({
	id: z.enum(ITEM_IDS),
	score: z
		.number()
		.int()
		.min(1)
		.max(5)
		.nullable()
		.describe(
			"1 to 5. null means not applicable, allowed only where the rubric says so.",
		),
	notApplicableReason: z
		.string()
		.nullable()
		.describe("Why the item is not applicable. null when scored."),
	reason: z.string().min(1).describe("One plain line on why this score."),
	evidence: z.array(EvidenceSchema),
});

const HighlightSchema = z.object({
	itemId: z.enum(ITEM_IDS),
	evidence: EvidenceSchema,
});

export const AiOutputSchema = z.object({
	isClass: z
		.boolean()
		.describe("false only when the video is clearly not a class."),
	notClassEvidence: EvidenceSchema.nullable(),
	teacher: z.object({
		identified: z.boolean(),
		evidence: EvidenceSchema.nullable().describe(
			"The moment the teacher's tile is named.",
		),
	}),
	summary: z.string().min(1).describe("One line on the class as a whole."),
	items: z.array(ItemSchema).length(ITEM_IDS.length),
	strengths: z.array(HighlightSchema).max(3),
	fixes: z.array(HighlightSchema).max(3),
});

export type AiOutput = z.infer<typeof AiOutputSchema>;
export type AiEvidence = z.infer<typeof EvidenceSchema>;

/** JSON Schema keys the Gemini API supports. Others are removed before sending. */
const GEMINI_KEYS = new Set([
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

/** Keys whose value is a map of names to schemas, not a schema itself. */
const SCHEMA_MAPS = new Set(["properties", "$defs"]);

function keepGeminiKeys(node: unknown): unknown {
	if (Array.isArray(node)) return node.map(keepGeminiKeys);
	if (node === null || typeof node !== "object") return node;
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(node)) {
		if (!GEMINI_KEYS.has(key)) continue;
		if (SCHEMA_MAPS.has(key) && value && typeof value === "object") {
			out[key] = Object.fromEntries(
				Object.entries(value).map(([name, schema]) => [
					name,
					keepGeminiKeys(schema),
				]),
			);
		} else {
			out[key] = keepGeminiKeys(value);
		}
	}
	return out;
}

/** The schema for `generationConfig.responseFormat.text.schema`. */
export const aiJsonSchema = keepGeminiKeys(z.toJSONSchema(AiOutputSchema));
