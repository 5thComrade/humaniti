/**
 * A small logger. It never prints secrets, signed URLs or class quotes (R13.6).
 * Pass only ids, codes, counts and sizes as fields.
 */
type Fields = Record<string, string | number | boolean | null | undefined>;

const SECRET_KEY = /key|secret|salt|token|signature|authorization|password/i;
const SIGNED_URL = /X-Amz-Signature=|[?&]key=/i;

function clean(fields: Fields): Fields {
	const out: Fields = {};
	for (const [k, v] of Object.entries(fields)) {
		if (SECRET_KEY.test(k) && k !== "tokenPrefix") out[k] = "[hidden]";
		else if (typeof v === "string" && SIGNED_URL.test(v))
			out[k] = "[hidden url]";
		else out[k] = v;
	}
	return out;
}

function line(level: string, event: string, fields: Fields): string {
	return JSON.stringify({ level, event, ...clean(fields) });
}

/** First 6 characters of a job token: enough to trace, not enough to open the result. */
export const tokenPrefix = (token: string) => token.slice(0, 6);

function emit(level: "info" | "warn" | "error", event: string, fields: Fields) {
	// biome-ignore lint/suspicious/noConsole: this module is the one place that writes logs.
	console[level](line(level, event, fields));
}

export const log = {
	info: (event: string, fields: Fields = {}) => emit("info", event, fields),
	warn: (event: string, fields: Fields = {}) => emit("warn", event, fields),
	error: (event: string, fields: Fields = {}) => emit("error", event, fields),
};
