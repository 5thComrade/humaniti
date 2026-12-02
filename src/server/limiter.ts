import { DurableObject } from "cloudflare:workers";
import { getConfig } from "./env";

const HOUR_MS = 60 * 60 * 1000;
const KEEP_MS = 8 * 24 * HOUR_MS;

export type ReserveResult =
	| { ok: true }
	| {
			ok: false;
			code: "ip_limit" | "daily_limit" | "busy";
			retryAfterSec: number;
	  };

export type AcquireResult =
	| { acquired: true }
	| { acquired: false; position: number; waitedMs: number };

/** A running slot older than this is freed (R4.10). */
const STUCK_MS = 30 * 60 * 1000;

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function secUntilNextUtcDay(now: number): number {
	const next = new Date(now);
	next.setUTCHours(24, 0, 0, 0);
	return Math.ceil((next.getTime() - now) / 1000);
}

/**
 * One instance, named "global", holds exact counts for the whole app (R4.1).
 * It stores only a salted IP hash, never the IP.
 * It also runs the line: jobs wait in `queue` and at most MAX_RUNNING hold a slot (R4.5 to R4.10).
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
		// started_at is null while the job waits, and set once it holds a running slot.
		this.sql.exec(`CREATE TABLE IF NOT EXISTS queue (
			token TEXT PRIMARY KEY,
			queued_at INTEGER NOT NULL,
			started_at INTEGER
		)`);
	}

	private waitingCount(): number {
		return this.sql
			.exec<{ n: number }>(
				"SELECT COUNT(*) AS n FROM queue WHERE started_at IS NULL",
			)
			.one().n;
	}

	/**
	 * Gives the job a running slot when fewer than MAX_RUNNING run and it is first in line.
	 * Joins the line on the first call. Frees slots stuck for over 30 min first.
	 */
	acquire(token: string, now: number): AcquireResult {
		const { MAX_RUNNING, MAX_QUEUE_WAIT_MIN } = getConfig();
		this.sql.exec(
			"DELETE FROM queue WHERE started_at IS NOT NULL AND started_at < ?",
			now - STUCK_MS,
		);
		// A waiting job whose Workflow died would block the line. Drop it well after its own timeout.
		this.sql.exec(
			"DELETE FROM queue WHERE started_at IS NULL AND queued_at < ?",
			now - (MAX_QUEUE_WAIT_MIN + 5) * 60_000,
		);
		this.sql.exec(
			"INSERT OR IGNORE INTO queue (token, queued_at) VALUES (?, ?)",
			token,
			now,
		);

		const me = this.sql
			.exec<{ queued_at: number; started_at: number | null }>(
				"SELECT queued_at, started_at FROM queue WHERE token = ?",
				token,
			)
			.one();
		if (me.started_at !== null) return { acquired: true };

		const running = this.sql
			.exec<{ n: number }>(
				"SELECT COUNT(*) AS n FROM queue WHERE started_at IS NOT NULL",
			)
			.one().n;
		const ahead = this.sql
			.exec<{ n: number }>(
				"SELECT COUNT(*) AS n FROM queue WHERE started_at IS NULL AND (queued_at < ? OR (queued_at = ? AND token < ?))",
				me.queued_at,
				me.queued_at,
				token,
			)
			.one().n;

		if (running < MAX_RUNNING && ahead === 0) {
			this.sql.exec(
				"UPDATE queue SET started_at = ? WHERE token = ?",
				now,
				token,
			);
			return { acquired: true };
		}
		return {
			acquired: false,
			position: ahead + 1,
			waitedMs: now - me.queued_at,
		};
	}

	/** Frees the running slot, so the next job in line can start (R4.9). */
	release(token: string): void {
		this.sql.exec("DELETE FROM queue WHERE token = ?", token);
	}

	/** Counts the job against the per-IP and daily limits, or refuses it (R4.2 to R4.4). */
	reserve(ipHash: string, token: string, now: number): ReserveResult {
		const { PER_IP_PER_HOUR, DAILY_JOBS, MAX_QUEUE } = getConfig();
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

		if (this.waitingCount() >= MAX_QUEUE) {
			return { ok: false, code: "busy", retryAfterSec: 300 };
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
		this.sql.exec("DELETE FROM queue WHERE token = ?", token);
	}
}

export const limiter = (env: Env) => env.LIMITER.getByName("global");

/** The user's message for a refused reserve (R4.3, R4.4, R4.7). */
export function limitMessage(
	code: "ip_limit" | "daily_limit" | "busy",
	retryAfterSec: number,
): string {
	if (code === "daily_limit") return "Daily limit reached, try again tomorrow.";
	if (code === "busy") return "The app is busy, try again in a few minutes.";
	const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
	return `Upload limit reached. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
