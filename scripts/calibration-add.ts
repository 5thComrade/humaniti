/**
 * Saves one run's item scores for calibration (R14.4, R14.5).
 * Usage: pnpm calibration:add <token> <batch> <expected grade>
 * It keeps only ids and scores: no evidence text, no names, no video data.
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { z } from "zod";
import { GRADES, ITEM_IDS } from "../src/grading/rubric";

const BASE_URL =
	process.env.CALIBRATE_URL ?? "https://humaniti.dev-chiramel.workers.dev";

const Args = z.tuple([
	z.string().regex(/^[A-Za-z0-9_-]{22}$/, "token must be 22 characters"),
	z.string().regex(/^B\d{3,4}$/, "batch looks like B491"),
	z.enum(GRADES),
]);

const Answer = z.object({
	state: z.string(),
	result: z
		.object({
			ungradableReason: z.string().nullable(),
			items: z.array(
				z.object({ id: z.enum(ITEM_IDS), score: z.number().nullable() }),
			),
			meta: z.object({
				model: z.string(),
				rubricVersion: z.string(),
				promptVersion: z.string(),
			}),
		})
		.nullable(),
});

async function main() {
	const [token, batch, expected] = Args.parse(process.argv.slice(2));
	const res = await fetch(`${BASE_URL}/api/jobs/${token}?result=1`);
	if (!res.ok) throw new Error(`The job answered ${res.status}`);
	const job = Answer.parse(await res.json());
	if (!job.result) throw new Error(`The job is ${job.state}, not finished`);

	await mkdir("calibration", { recursive: true });
	const taken = (await readdir("calibration")).filter((f) =>
		f.startsWith(`${batch}-`),
	).length;
	const file = `calibration/${batch}-${taken + 1}.json`;
	const record = {
		batch,
		expected,
		isClass: job.result.ungradableReason !== "not_a_class",
		model: job.result.meta.model,
		promptVersion: job.result.meta.promptVersion,
		rubricVersionAtRun: job.result.meta.rubricVersion,
		items: job.result.items.map((i) => ({ id: i.id, score: i.score })),
	};
	await writeFile(file, `${JSON.stringify(record, null, "\t")}\n`);
	process.stdout.write(`Saved ${file}\n`);
}

main().catch((err: unknown) => {
	process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
	process.exit(1);
});
