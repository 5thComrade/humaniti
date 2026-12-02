import { useEffect, useState } from "react";
import type { Result } from "#/grading/result";
import type { JobState, PublicJob } from "#/server/jobs";

const POLL_MS = 3000;
const FINAL: readonly JobState[] = ["done", "ungradable", "rejected", "failed"];

export type JobWithResult = PublicJob & { result: Result | null };

export type JobView =
	| { kind: "loading" }
	| { kind: "missing" }
	| { kind: "job"; job: JobWithResult; offline: boolean };

/** Polls the job every 3 s while it runs and stops on a final state (R10.4). */
export function useJob(token: string): JobView {
	const [view, setView] = useState<JobView>({ kind: "loading" });

	useEffect(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const tick = async () => {
			let again = true;
			try {
				const res = await fetch(
					`/api/jobs/${encodeURIComponent(token)}?result=1`,
					{
						cache: "no-store",
					},
				);
				if (stopped) return;
				if (res.status === 404) {
					setView({ kind: "missing" });
					again = false;
				} else if (res.ok) {
					const job = (await res.json()) as JobWithResult;
					setView({ kind: "job", job, offline: false });
					again = !FINAL.includes(job.state);
				} else {
					setView((v) => (v.kind === "job" ? { ...v, offline: true } : v));
				}
			} catch {
				if (stopped) return;
				setView((v) => (v.kind === "job" ? { ...v, offline: true } : v));
			}
			if (again && !stopped) timer = setTimeout(tick, POLL_MS);
		};

		void tick();
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	}, [token]);

	return view;
}
