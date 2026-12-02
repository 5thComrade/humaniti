/**
 * Gemini prices in USD per 1M tokens, with the dates they apply (R11.9).
 * Source: design section 1, F4. Thinking tokens are billed as output.
 */
type PriceRow = {
	model: string;
	from: string;
	inputPerM: number;
	outputPerM: number;
};

const PRICES: readonly PriceRow[] = [
	{
		model: "gemini-3.8-flash",
		from: "2026-01-01",
		inputPerM: 0.75,
		outputPerM: 3.75,
	},
	{
		model: "gemini-3.8-flash",
		from: "2027-01-01",
		inputPerM: 1.5,
		outputPerM: 7.5,
	},
];

export type TokenCounts = { input: number; output: number; thinking: number };

export type Cost = { usd: number; priceFrom: string };

/** Returns null when the model has no price row for that date. */
export function aiCost(
	model: string,
	tokens: TokenCounts,
	at: Date,
): Cost | null {
	const day = at.toISOString().slice(0, 10);
	const row = PRICES.filter((p) => p.model === model && p.from <= day)
		.sort((a, b) => b.from.localeCompare(a.from))
		.at(0);
	if (!row) return null;
	const usd =
		(tokens.input * row.inputPerM +
			(tokens.output + tokens.thinking) * row.outputPerM) /
		1_000_000;
	return { usd, priceFrom: row.from };
}
