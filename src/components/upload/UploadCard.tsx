import {
	CloudUploadIcon,
	FilmIcon,
	LinkIcon,
	RotateCcwIcon,
	XIcon,
} from "@animateicons/react/lucide";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { type DragEvent, useId, useRef, useState } from "react";
import { Alert } from "#/components/ui/Alert";
import { Button } from "#/components/ui/Button";
import { Tabs } from "#/components/ui/Tabs";
import { cn } from "#/lib/cn";
import { addRecent } from "#/lib/recent";
import {
	checkFileInBrowser,
	checkLengthInBrowser,
	type Limits,
	readDuration,
	UploadError,
	uploadRecording,
} from "#/lib/upload-client";
import { LinkForm } from "./LinkForm";

type Phase =
	| { kind: "idle" }
	| { kind: "reading"; file: File }
	| { kind: "uploading"; file: File; sent: number; startedAt: number }
	| { kind: "starting"; file: File }
	| { kind: "error"; message: string; file: File | null };

const mb = (bytes: number) =>
	`${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

function timeLeft(
	sent: number,
	total: number,
	startedAt: number,
): string | null {
	const elapsed = (Date.now() - startedAt) / 1000;
	if (elapsed < 2 || sent === 0) return null;
	const sec = ((total - sent) / sent) * elapsed;
	if (sec < 60) return "Less than a minute left";
	return `About ${Math.round(sec / 60)} min left`;
}

/** Drop zone plus file picker, one file at a time (R1.1, R1.2). */
export function UploadCard({ limits }: { limits: Limits }) {
	const navigate = useNavigate();
	const inputId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const abortRef = useRef<AbortController | null>(null);
	const [phase, setPhase] = useState<Phase>({ kind: "idle" });
	const [dragging, setDragging] = useState(false);
	const [mode, setMode] = useState<"file" | "link">("file");

	const busy =
		phase.kind === "reading" ||
		phase.kind === "uploading" ||
		phase.kind === "starting";

	async function start(file: File) {
		const typeOrSize = checkFileInBrowser(file, limits);
		if (typeOrSize)
			return setPhase({ kind: "error", message: typeOrSize, file: null });

		setPhase({ kind: "reading", file });
		const durationSec = await readDuration(file);
		const length = checkLengthInBrowser(durationSec, limits);
		if (length) return setPhase({ kind: "error", message: length, file: null });

		const controller = new AbortController();
		abortRef.current = controller;
		const startedAt = Date.now();
		setPhase({ kind: "uploading", file, sent: 0, startedAt });
		try {
			const token = await uploadRecording(file, durationSec, {
				signal: controller.signal,
				onProgress: (sent, total) =>
					setPhase(
						sent >= total
							? { kind: "starting", file }
							: { kind: "uploading", file, sent, startedAt },
					),
			});
			// Remember it on this device, so it can be found again from the home page (R20.1).
			addRecent({
				token,
				fileName: file.name,
				createdAt: new Date().toISOString(),
			});
			await navigate({ to: "/r/$token", params: { token } });
		} catch (err) {
			if (controller.signal.aborted) return setPhase({ kind: "idle" });
			const message =
				err instanceof UploadError
					? err.message
					: "The upload failed. Please try again.";
			setPhase({ kind: "error", message, file });
		} finally {
			abortRef.current = null;
		}
	}

	function pick(files: FileList | null) {
		if (busy || !files || files.length === 0) return;
		if (files.length > 1) {
			return setPhase({
				kind: "error",
				message: "Drop one recording at a time.",
				file: null,
			});
		}
		void start(files[0]);
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		setDragging(false);
		pick(e.dataTransfer.files);
	}

	const limitsLine = `MP4 or MOV, up to ${limits.maxFileMb} MB, ${limits.minMinutes} to ${limits.maxMinutes} minutes`;

	return (
		<section
			aria-labelledby={`${inputId}-title`}
			className="rounded-2xl border border-line bg-surface p-2 shadow-card"
		>
			<h2 id={`${inputId}-title`} className="sr-only">
				Upload a class recording
			</h2>
			<input
				ref={inputRef}
				id={inputId}
				type="file"
				accept=".mp4,.mov,video/mp4,video/quicktime"
				className="sr-only"
				tabIndex={-1}
				onChange={(e) => {
					pick(e.target.files);
					e.target.value = "";
				}}
			/>

			{!(phase.kind === "uploading" || phase.kind === "starting") && (
				<div className="p-1 pb-2">
					<Tabs
						label="How to add the recording"
						idBase={inputId}
						value={mode}
						onChange={setMode}
						items={[
							{ id: "file", label: "Upload a file", icon: FilmIcon },
							{ id: "link", label: "Paste a link", icon: LinkIcon },
						]}
					/>
				</div>
			)}

			{phase.kind === "uploading" || phase.kind === "starting" ? (
				<UploadingView
					phase={phase}
					onCancel={() => abortRef.current?.abort()}
				/>
			) : mode === "link" ? (
				<div
					role="tabpanel"
					id={`${inputId}-panel-link`}
					aria-labelledby={`${inputId}-tab-link`}
				>
					<LinkForm limitsLine={limitsLine} />
				</div>
			) : (
				<motion.div
					role="tabpanel"
					id={`${inputId}-panel-file`}
					aria-labelledby={`${inputId}-tab-file`}
					onDragEnter={(e) => {
						e.preventDefault();
						if (!busy) setDragging(true);
					}}
					onDragOver={(e) => e.preventDefault()}
					onDragLeave={(e) => {
						if (!e.currentTarget.contains(e.relatedTarget as Node))
							setDragging(false);
					}}
					onDrop={onDrop}
					animate={{ y: dragging ? -2 : 0 }}
					transition={{ duration: 0.15, ease: "easeOut" }}
					className={cn(
						"flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors duration-150 sm:py-14",
						dragging
							? "border-accent bg-accent-soft"
							: "border-accent/25 bg-accent-soft/40 hover:border-accent/45",
					)}
				>
					<span
						className={cn(
							"mb-4 inline-flex size-12 items-center justify-center rounded-full transition-colors",
							dragging
								? "bg-accent text-white"
								: "bg-surface text-accent shadow-card ring-1 ring-accent/15",
						)}
					>
						<CloudUploadIcon size={22} aria-hidden className="inline-flex" />
					</span>
					<p className="text-[17px] font-semibold text-ink">
						{dragging ? "Drop to upload" : "Drop a class recording here"}
					</p>
					<p className="mt-1 text-ink-2">{limitsLine}</p>
					<div className="mt-6">
						<Button
							size="lg"
							icon={FilmIcon}
							loading={phase.kind === "reading"}
							loadingText="Checking recording..."
							onClick={() => inputRef.current?.click()}
						>
							Choose file
						</Button>
					</div>
				</motion.div>
			)}

			<AnimatePresence initial={false}>
				{phase.kind === "error" && mode === "file" && (
					<motion.div
						initial={{ opacity: 0, y: -4 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.15 }}
						className="p-2 pt-3"
					>
						<Alert
							tone="error"
							title="This recording can't be uploaded"
							action={
								phase.file ? (
									<Button
										variant="secondary"
										icon={RotateCcwIcon}
										onClick={() => phase.file && start(phase.file)}
									>
										Try again
									</Button>
								) : (
									<Button
										variant="secondary"
										icon={FilmIcon}
										onClick={() => inputRef.current?.click()}
									>
										Choose another file
									</Button>
								)
							}
						>
							{phase.message}
						</Alert>
					</motion.div>
				)}
			</AnimatePresence>
			<p className="px-4 pt-3 pb-2 text-center text-[13px] text-ink-2">
				Recordings stay private and are deleted after 7 days. Only you get the
				result link.
			</p>
		</section>
	);
}

function UploadingView({
	phase,
	onCancel,
}: {
	phase: Extract<Phase, { kind: "uploading" | "starting" }>;
	onCancel: () => void;
}) {
	const { file } = phase;
	const sent = phase.kind === "uploading" ? phase.sent : file.size;
	const pct = Math.min(100, Math.round((sent / file.size) * 100));
	const left =
		phase.kind === "uploading"
			? timeLeft(sent, file.size, phase.startedAt)
			: null;

	return (
		<div className="rounded-xl bg-ground/60 px-6 py-10 sm:px-10">
			<div className="flex items-start gap-4">
				<span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-2">
					<FilmIcon size={18} aria-hidden className="inline-flex" />
				</span>
				<div className="min-w-0 flex-1">
					<p className="truncate font-medium text-ink" title={file.name}>
						{file.name}
					</p>
					<p className="tabular text-[14px] text-ink-2">
						{phase.kind === "starting"
							? "Upload done. Starting the check..."
							: `${mb(sent)} of ${mb(file.size)}${left ? `, ${left.toLowerCase()}` : ""}`}
					</p>
				</div>
				<span className="tabular font-mono text-[14px] font-medium text-ink">
					{pct}%
				</span>
			</div>
			<div
				role="progressbar"
				aria-label="Upload progress"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={pct}
				className="mt-5 h-2 overflow-hidden rounded-full bg-line"
			>
				<motion.div
					className="h-full rounded-full bg-accent"
					initial={false}
					animate={{ width: `${pct}%` }}
					transition={{ type: "spring", stiffness: 120, damping: 24 }}
				/>
			</div>
			<div className="mt-6 flex justify-center">
				{phase.kind === "starting" ? (
					<Button
						variant="secondary"
						loading
						loadingText="Starting the check..."
					>
						Starting
					</Button>
				) : (
					<Button variant="secondary" icon={XIcon} onClick={onCancel}>
						Cancel upload
					</Button>
				)}
			</div>
		</div>
	);
}
