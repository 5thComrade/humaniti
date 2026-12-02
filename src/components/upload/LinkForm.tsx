import { ArrowRightIcon } from "@animateicons/react/lucide";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useId, useState } from "react";
import { Alert } from "#/components/ui/Alert";
import { Button } from "#/components/ui/Button";
import { addRecent } from "#/lib/recent";

/** Paste an https link straight to an MP4 or MOV file (R2). */
export function LinkForm({ limitsLine }: { limitsLine: string }) {
	const navigate = useNavigate();
	const inputId = useId();
	const hintId = useId();
	const [url, setUrl] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(e: FormEvent) {
		e.preventDefault();
		if (busy) return;
		if (!/^https:\/\//i.test(url.trim())) {
			setError("Use a link that starts with https://.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			const res = await fetch("/api/links", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ url: url.trim() }),
			});
			const data = (await res.json().catch(() => null)) as {
				token?: string;
				fileName?: string;
				message?: string;
			} | null;
			if (!res.ok || !data?.token) {
				setError(
					data?.message ?? "The server did not answer. Please try again.",
				);
				return;
			}
			addRecent({
				token: data.token,
				fileName: data.fileName ?? "Linked video",
				createdAt: new Date().toISOString(),
			});
			await navigate({ to: "/r/$token", params: { token: data.token } });
		} catch {
			setError(
				"We could not reach the server. Check your connection and try again.",
			);
		} finally {
			setBusy(false);
		}
	}

	return (
		<form
			onSubmit={submit}
			noValidate
			className="rounded-xl border border-dashed border-accent/25 bg-accent-soft/40 px-6 py-10 sm:px-10"
		>
			<label
				htmlFor={inputId}
				className="block text-[17px] font-semibold text-ink"
			>
				Paste a direct link to the recording
			</label>
			<p id={hintId} className="mt-1 text-ink-2">
				The link must end in the video file itself, such as .mp4 or .mov.{" "}
				{limitsLine}.
			</p>
			<div className="mt-5 flex flex-col gap-3 sm:flex-row">
				<input
					id={inputId}
					type="url"
					inputMode="url"
					autoComplete="off"
					spellCheck={false}
					placeholder="https://example.com/class-recording.mp4"
					value={url}
					onChange={(e) => setUrl(e.target.value)}
					aria-describedby={hintId}
					aria-invalid={error ? true : undefined}
					className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3.5 text-[15px] text-ink shadow-card placeholder:text-ink-3 focus-visible:border-accent"
				/>
				<Button
					type="submit"
					size="lg"
					icon={ArrowRightIcon}
					loading={busy}
					loadingText="Checking link..."
				>
					Grade this link
				</Button>
			</div>
			<p className="mt-3 text-[13px] text-ink-2">
				Zoom, Google Drive and Dropbox share pages don't work. Download the file
				and upload it instead.
			</p>
			<AnimatePresence initial={false}>
				{error && (
					<motion.div
						initial={{ opacity: 0, y: -4 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.15 }}
						className="mt-4"
					>
						<Alert tone="error" title="This link can't be used">
							{error}
						</Alert>
					</motion.div>
				)}
			</AnimatePresence>
		</form>
	);
}
