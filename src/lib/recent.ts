import { z } from "zod";

/**
 * "Recent on this device" (R20, design section 14.1).
 * Lives only in this browser's local storage. The server keeps no list.
 */
const KEY = "class-grader:recent:v1";
const MAX = 10;
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const Entry = z.object({
	token: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
	fileName: z.string().max(255),
	createdAt: z.string(),
});

export type RecentEntry = z.infer<typeof Entry>;

function write(entries: RecentEntry[]) {
	try {
		localStorage.setItem(KEY, JSON.stringify(entries));
	} catch {
		// No storage (private mode, full, blocked): the list is just not kept (R20.10).
	}
}

/** Valid entries newer than 7 days, newest first, at most 10. Bad entries are dropped. */
export function readRecent(): RecentEntry[] {
	try {
		const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		if (!Array.isArray(raw)) return [];
		const cutoff = Date.now() - KEEP_MS;
		return raw
			.map((e) => Entry.safeParse(e))
			.flatMap((r) => (r.success ? [r.data] : []))
			.filter((e) => Date.parse(e.createdAt) > cutoff)
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.slice(0, MAX);
	} catch {
		return [];
	}
}

export function addRecent(entry: RecentEntry) {
	write(
		[entry, ...readRecent().filter((e) => e.token !== entry.token)].slice(
			0,
			MAX,
		),
	);
}

export function removeRecent(token: string) {
	write(readRecent().filter((e) => e.token !== token));
}
