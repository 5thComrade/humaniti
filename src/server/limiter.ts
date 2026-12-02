import { DurableObject } from "cloudflare:workers";
import { getConfig } from "./env";

const HOUR_MS = 60 * 60 * 1000;
const KEEP_MS = 8 * 24 * HOUR_MS;

export type ReserveResult =
	| { ok: true }
	| { ok: false; code: "ip_limit" | "daily_limit"; retryAfterSec: number };

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function secUntilNextUtcDay(now: number): number {
	const next = new Date(now);
	next.setUTCHours(24, 0, 0, 0);
	return Math.ceil((next.getTime() - now) / 1000);
}

/**
 * One instance, named "global", holds exact counts for the whole app (R4.1).
 * It stores only a salted IP hash, never the IP.
 * The queue and running slots are added in task 3.1.
 */
export class Limiter extends DurableObject<Env> {
	private sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(`CREATE TABLE IF NOT EXISTS jobs (
			token TEXT PRIMARY KEY,
			ip_hash TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			day TEXT NOT NULL
		)`);
		this.sql.exec(
			"CREATE INDEX IF NOT EXISTS jobs_ip ON jobs (ip_hash, created_at)",
		);
		this.sql.exec("CREATE INDEX IF NOT EXISTS jobs_day ON jobs (day)");
	}

	/** Counts the job against the per-IP and daily limits, or refuses it (R4.2 to R4.4). */
	reserve(ipHash: string, token: string, now: number): ReserveResult {
		const { PER_IP_PER_HOUR, DAILY_JOBS } = getConfig();
		this.sql.exec("DELETE FROM jobs WHERE created_at < ?", now - KEEP_MS);

		const ipRows = this.sql
			.exec<{ created_at: number }>(
				"SELECT created_at FROM jobs WHERE ip_hash = ? AND created_at > ? ORDER BY created_at ASC",
				ipHash,
				now - HOUR_MS,
			)
			.toArray();
		if (ipRows.length >= PER_IP_PER_HOUR) {
			const freeAt =
				ipRows[ipRows.length - PER_IP_PER_HOUR].created_at + HOUR_MS;
			return {
				ok: false,
				code: "ip_limit",
				retryAfterSec: Math.ceil((freeAt - now) / 1000),
			};
		}

		const day = utcDay(now);
		const { n } = this.sql
			.exec<{ n: number }>("SELECT COUNT(*) AS n FROM jobs WHERE day = ?", day)
			.one();
		if (n >= DAILY_JOBS) {
			return {
				ok: false,
				code: "daily_limit",
				retryAfterSec: secUntilNextUtcDay(now),
			};
		}

		this.sql.exec(
			"INSERT INTO jobs (token, ip_hash, created_at, day) VALUES (?, ?, ?, ?)",
			token,
			ipHash,
			now,
			day,
		);
		return { ok: true };
	}

	/** Removes the job from the counts, for example when its upload is cancelled (R1.10). */
	giveBack(token: string): void {
		this.sql.exec("DELETE FROM jobs WHERE token = ?", token);
	}
}

export const limiter = (env: Env) => env.LIMITER.getByName("global");
