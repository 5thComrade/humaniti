/**
 * Turns a Kiro chat transcript (JSONL) into clean Markdown (R15, design section 18).
 * Usage: pnpm export:chat <transcript.jsonl> [out.md]
 * Keeps only the user's messages and the assistant's replies, then redacts
 * secrets, emails, local paths, result tokens and every name in .redact-names.txt.
 * Review the output before it goes into the repo.
 */
import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";

const Line = z.object({
	role: z.string(),
	content: z.unknown(),
	ts: z.union([z.string(), z.number()]).optional(),
	meta: z.object({ human: z.boolean().optional() }).passthrough().optional(),
});

/** Blocks the runtime injects around a message. They are not part of the conversation. */
const INJECTED: RegExp[] = [
	/\[AGENT SYSTEM PROMPT\][\s\S]*?\[END AGENT SYSTEM PROMPT\]/g,
	/\[SESSION CONTEXT[\s\S]*?\[END OF SESSION CONTEXT\]/g,
	/\[CONVERSATION HISTORY[\s\S]*?\[END CONVERSATION HISTORY\]/g,
	/\[RESPONSE PREFERENCES[\s\S]*?\[END RESPONSE PREFERENCES\]/g,
	/\[REPLY FORMAT RULES\][\s\S]*?(?=\[CURRENT USER REQUEST|$)/g,
	/\[CURRENT USER REQUEST[^\]]*\]/g,
	/\[PREVIOUS TURN WAS CANCELLED[\s\S]*?\[END PREVIOUS TURN\]/g,
	/<EnvironmentContext>[\s\S]*?<\/EnvironmentContext>/g,
	/<session_context>[\s\S]*?<\/session_context>/g,
	/\[Skill: [^\]]+\][\s\S]*?(?=\n\n[A-Z$]|$)/g,
	/^\[(RUNTIME|PROJECT|RESOURCES|FOLDER)\].*$/gm,
	/<!-- keep-visible -->/g,
];

/** Patterns that look like secrets. Each is replaced, never printed. */
const SECRETS: [RegExp, string][] = [
	[/AIza[0-9A-Za-z_-]{30,}/g, "[api key]"],
	[/\b(sk|pk|rk)-[A-Za-z0-9_-]{20,}/g, "[api key]"],
	[/\bgh[pousr]_[A-Za-z0-9]{30,}/g, "[token]"],
	[/\bAKIA[0-9A-Z]{16}\b/g, "[access key]"],
	[/\b(Bearer|token)\s+[A-Za-z0-9._~+/=-]{20,}/gi, "$1 [token]"],
	[/X-Amz-[A-Za-z]+=[^&\s)]+/g, "X-Amz-[signed]"],
	[/\b[a-f0-9]{32,}\b/gi, "[hex id]"],
	[/\b[A-Za-z0-9_-]{40,}\b/g, "[long secret]"],
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Windows and Unix home paths: keep the part after the user folder. */
const HOME_PATH =
	/([A-Za-z]:\\Users\\|\/(?:home|Users)\/|\/c\/Users\/)[^\\/\s`'")]+/gi;
/** Result links carry a private 22-character token. */
const RESULT_TOKEN =
	/(\/r\/|\/api\/jobs\/|grade-workflow:\s*)[A-Za-z0-9_-]{22}\b/g;
const BARE_TOKEN =
	/\b(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])[A-Za-z0-9_-]{22}\b/g;

function escapeRegex(s: string) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function readNames(): Promise<string[]> {
	try {
		const text = await readFile(".redact-names.txt", "utf8");
		return text
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter((l) => l && !l.startsWith("#"))
			.sort((a, b) => b.length - a.length);
	} catch {
		return [];
	}
}

export function clean(text: string, names: string[]): string {
	let out = text;
	for (const re of INJECTED) out = out.replace(re, "");
	for (const [re, sub] of SECRETS) out = out.replace(re, sub);
	out = out.replace(EMAIL, "[email]");
	out = out.replace(HOME_PATH, "~");
	out = out.replace(RESULT_TOKEN, "$1[token]");
	out = out.replace(BARE_TOKEN, "[token]");
	// No word boundaries: names also hide inside paths and logins, such as "Usersjdoe".
	for (const name of names)
		out = out.replace(new RegExp(escapeRegex(name), "gi"), "[name]");
	return out.replace(/\n{3,}/g, "\n\n").trim();
}

function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content
			.map((p) =>
				p && typeof p === "object" && "text" in p && typeof p.text === "string"
					? p.text
					: "",
			)
			.join("\n");
	}
	return "";
}

async function main() {
	const [input, output = "ai-history/chat.md"] = process.argv.slice(2);
	if (!input)
		throw new Error("Usage: pnpm export:chat <transcript.jsonl> [out.md]");
	const names = await readNames();
	const raw = await readFile(input, "utf8");

	const parts: string[] = [
		"# AI chat history",
		"",
		"Exported from Kiro. Only my messages and the assistant's replies. Secrets, emails, paths, result tokens and names are redacted.",
		"",
	];
	let kept = 0;
	for (const lineText of raw.split(/\r?\n/)) {
		if (!lineText.trim()) continue;
		let json: unknown;
		try {
			json = JSON.parse(lineText);
		} catch {
			continue;
		}
		const line = Line.safeParse(json);
		if (!line.success) continue;
		const { role, content, meta } = line.data;
		const isUser = role === "user" && meta?.human !== false;
		if (!isUser && role !== "assistant") continue; // Drops tool calls, tool output and system text.
		const text = clean(textOf(content), names);
		if (!text) continue;
		// A rule and a bold label, so headings inside a message don't clash with the speaker label.
		parts.push("---", "", `**${isUser ? "Me" : "Kiro"}**`, "", text, "");
		kept++;
	}

	await writeFile(output, `${parts.join("\n")}\n`);
	process.stdout.write(
		`Wrote ${kept} messages to ${output}. Review it before committing.\n`,
	);
}

main().catch((err: unknown) => {
	process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
	process.exit(1);
});
