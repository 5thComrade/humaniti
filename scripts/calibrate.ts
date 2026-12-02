/**
 * Re-grades every saved calibration run with the current rubric. No AI call (R14.4, R14.5).
 * Usage: pnpm calibrate
 */
import { readdir, readFile } from "node:fs/promises";
import { z } from "zod";
import { grade } from "../src/grading/grade";
import { GRADES, ITEM_IDS, RUBRIC_VERSION } from "../src/grading/rubric";

const Run = z.object({
	batch: z.string(),
	expected: z.enum(GRADES),
	isClass: z.boolean(),
	promptVersion: z.string(),
	items: z.array(
		z.object({ id: z.enum(ITEM_IDS), score: z.number().nullable() }),
	),
});

const pad = (s: string | number, n: number) => String(s).padEnd(n);

async function main() {
	const files = (await readdir("calibration"))
		.filter((f) => f.endsWith(".json"))
		.sort();
	const rows = [];
	for (const file of files) {
		const run = Run.parse(
			JSON.parse(await readFile(`calibration/${file}`, "utf8")),
		);
		const result = grade(run.isClass, run.items);
		const got =
			result.outcome === "graded"
				? result.grade
				: `ungradable (${result.reason})`;
		const score = result.outcome === "graded" ? result.score : "-";
		rows.push({ file, run, got, score, match: got === run.expected });
	}

	const out = [
		`Rubric ${RUBRIC_VERSION}`,
		"",
		`${pad("Run", 14)}${pad("Expected", 11)}${pad("Score", 7)}${pad("Grade", 12)}${pad("Prompt", 15)}Match`,
		...rows.map(
			(r) =>
				`${pad(r.file.replace(".json", ""), 14)}${pad(r.run.expected, 11)}${pad(r.score, 7)}${pad(r.got, 12)}${pad(r.run.promptVersion, 15)}${r.match ? "yes" : "NO"}`,
		),
		"",
		`${rows.filter((r) => r.match).length} of ${rows.length} match`,
	];
	process.stdout.write(`${out.join("\n")}\n`);
}

main().catch((err: unknown) => {
	process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
	process.exit(1);
});
