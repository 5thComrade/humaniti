import { useIconHover } from "@animateicons/react";
import { ArrowRightIcon, XIcon } from "@animateicons/react/lucide";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { GRADE_STYLE, GradeMark } from "#/components/ui/GradeMark";
import { cn } from "#/lib/cn";
import { type RecentEntry, readRecent, removeRecent } from "#/lib/recent";
import type { JobState, PublicJob } from "#/server/jobs";

const REFRESH_MS = 10_000;
const FINAL: readonly JobState[] = ["done", "ungradable", "rejected", "failed"];

type Status = { kind: "loading" } | { kind: "job"; job: PublicJob };

const STATE_LABEL: Record<JobState, { label: string; dot: string }> = {
	uploading: { label: "Upload not finished", dot: "bg-average" },
	checking: { label: "Checking", dot: "bg-accent" },
	queued: { label: "Waiting in line", dot: "bg-good" },
	sending: { label: "Sending to AI", dot: "bg-accent" },
	watching: { label: "Watching", dot: "bg-accent" },
	scoring: { label: "Scoring", dot: "bg-accent" },
	done: { label: "Done", dot: "bg-excellent" },
	ungradable: { label: "Can't grade", dot: "bg-average" },
	rejected: { label: "Rejected", dot: "bg-poor" },
	failed: { label: "Failed", dot: "bg-poor" },
};

function StateBadge({ status }: { status: Status | undefined }) {
	if (!status || status.kind === "loading") {
		return (
			<span
				className="h-5 w-20 animate-pulse rounded-full bg-line"
				aria-hidden="true"
			/>
		);
	}
	const { job } = status;
	if (job.state === "done" && job.grade) {
		return (
			<span
				className={cn(
					"inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-[13px] font-medium text-ink",
					GRADE_STYLE[job.grade].soft,
				)}
			>
				<GradeMark grade={job.grade} className="size-3" />
				{job.grade}
				<span className="tabular font-mono text-ink-2">{job.score}</span>
			</span>
		);
	}
	const s = STATE_LABEL[job.state];
	return (
		<span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
			<span aria-hidden="true" className={cn("size-2 rounded-full", s.dot)} />
			{s.label}
		</span>
	);
}

function Row({
	entry,
	status,
	onRemove,
}: {
	entry: RecentEntry;
	status?: Status;
	onRemove: () => void;
}) {
	const open = useIconHover();
	const remove = useIconHover();
	const date = new Date(entry.createdAt).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
	});
	return (
		<motion.li
			layout
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0, height: 0 }}
			transition={{ duration: 0.2 }}
			className="flex items-center gap-1 border-b border-line last:border-b-0"
		>
			<Link
				to="/r/$token"
				params={{ token: entry.token }}
				{...open.triggerProps}
				onFocus={() => open.ref.current?.startAnimation()}
				onBlur={() => open.ref.current?.stopAnimation()}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 no-underline transition-colors hover:bg-ground"
			>
				<span className="min-w-0 flex-1">
					<span className="block truncate text-[14px] font-medium text-ink">
						{entry.fileName}
					</span>
					<span className="block text-[12px] text-ink-2">Uploaded {date}</span>
				</span>
				<StateBadge status={status} />
				<ArrowRightIcon
					ref={open.ref}
					size={15}
					aria-hidden
					className="inline-flex shrink-0 text-ink-2"
				/>
			</Link>
			<button
				type="button"
				onClick={onRemove}
				{...remove.triggerProps}
				onFocus={() => remove.ref.current?.startAnimation()}
				onBlur={() => remove.ref.current?.stopAnimation()}
				aria-label={`Remove ${entry.fileName} from this list`}
				title="Remove from this list"
				className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-ground hover:text-ink"
			>
				<XIcon ref={remove.ref} size={15} aria-hidden className="inline-flex" />
			</button>
		</motion.li>
	);
}

/** "Recent on this device" (R20). Renders only in the browser, after mount, and only when it has entries. */
export function RecentUploads() {
	const [entries, setEntries] = useState<RecentEntry[] | null>(null);
	const [status, setStatus] = useState<Record<string, Status>>({});

	// One effect on mount: read the list, then fetch each row's state. Removing a row does not refetch.
	useEffect(() => {
		const initial = readRecent();
		setEntries(initial);
		if (initial.length === 0) return;
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const load = async (list: RecentEntry[]) => {
			const results = await Promise.all(
				list.map(async (e) => {
					try {
						const res = await fetch(
							`/api/jobs/${encodeURIComponent(e.token)}`,
							{ cache: "no-store" },
						);
						if (res.status === 404)
							return { token: e.token, gone: true as const };
						if (!res.ok) return null;
						return { token: e.token, job: (await res.json()) as PublicJob };
					} catch {
						return null;
					}
				}),
			);
			if (stopped) return;
			const gone: string[] = [];
			const found: { token: string; job: PublicJob }[] = [];
			for (const r of results) {
				if (!r) continue;
				if ("gone" in r) gone.push(r.token);
				else if (r.job) found.push({ token: r.token, job: r.job });
			}
			for (const token of gone) removeRecent(token); // R20.6
			if (gone.length)
				setEntries((prev) =>
					(prev ?? []).filter((e) => !gone.includes(e.token)),
				);
			setStatus((prev) => {
				const next = { ...prev };
				for (const f of found) next[f.token] = { kind: "job", job: f.job };
				return next;
			});
			const running = found.filter((f) => !FINAL.includes(f.job.state));
			if (running.length > 0) {
				const tokens = new Set(running.map((r) => r.token));
				timer = setTimeout(
					() => void load(list.filter((e) => tokens.has(e.token))),
					REFRESH_MS,
				);
			}
		};

		void load(initial);
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	}, []);

	if (!entries || entries.length === 0) return null;

	return (
		<section aria-labelledby="recent-title" className="mt-6">
			<div className="flex items-baseline justify-between gap-2 px-1">
				<h2 id="recent-title" className="text-[15px] font-semibold text-ink">
					Recent on this device
				</h2>
				<p className="text-[12px] text-ink-2">Saved only in this browser</p>
			</div>
			<ul className="mt-2 rounded-2xl border border-line bg-surface px-1.5 py-1 shadow-card">
				<AnimatePresence initial={false}>
					{entries.map((e) => (
						<Row
							key={e.token}
							entry={e}
							status={status[e.token]}
							onRemove={() => {
								removeRecent(e.token);
								setEntries((prev) =>
									(prev ?? []).filter((x) => x.token !== e.token),
								);
							}}
						/>
					))}
				</AnimatePresence>
			</ul>
			<p className="mt-2 px-1 text-[12px] text-ink-2">
				Clearing your browser data removes this list. The recordings stay until
				their delete date.
			</p>
		</section>
	);
}
