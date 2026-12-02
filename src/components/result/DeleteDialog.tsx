import { TrashIcon, XIcon } from "@animateicons/react/lucide";
import { useId, useRef, useState } from "react";
import { Alert } from "#/components/ui/Alert";
import { Button } from "#/components/ui/Button";
import { removeRecent } from "#/lib/recent";

/**
 * "Delete now" with a confirm step (R18.1, R18.2).
 * Uses the native <dialog>: it traps focus, closes on Escape and returns focus to the button.
 */
export function DeleteNow({
	token,
	running,
	onDeleted,
}: {
	token: string;
	running: boolean;
	onDeleted: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const textId = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function confirm() {
		setBusy(true);
		setError(null);
		try {
			const res = await fetch(`/api/jobs/${encodeURIComponent(token)}`, {
				method: "DELETE",
			});
			if (!res.ok && res.status !== 404) {
				setError("The delete did not go through. Please try again.");
				return;
			}
			removeRecent(token); // R20.8
			dialog.current?.close();
			onDeleted();
		} catch {
			setError(
				"We could not reach the server. Check your connection and try again.",
			);
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<Button
				variant="secondary"
				icon={TrashIcon}
				onClick={() => dialog.current?.showModal()}
			>
				Delete now
			</Button>
			<dialog
				ref={dialog}
				aria-labelledby={titleId}
				aria-describedby={textId}
				onClose={() => setError(null)}
				className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-[0_12px_32px_oklch(0.22_0.02_260/0.18)] backdrop:bg-ink/30 open:animate-[dialog-in_150ms_ease-out]"
			>
				<div className="p-6">
					<div className="flex items-start justify-between gap-4">
						<h2
							id={titleId}
							className="text-[18px] leading-[26px] font-semibold"
						>
							Delete this recording now?
						</h2>
						<button
							type="button"
							aria-label="Close"
							onClick={() => dialog.current?.close()}
							className="-mt-1 -mr-2 inline-flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-ground hover:text-ink"
						>
							<XIcon size={16} aria-hidden className="inline-flex" />
						</button>
					</div>
					<p id={textId} className="mt-2 text-[14px] leading-[22px] text-ink-2">
						The recording and its result are removed for good.{" "}
						{running ? "The analysis stops now. " : ""}Anyone with this link
						will see that it is gone. This can't be undone.
					</p>
					{error && (
						<div className="mt-4">
							<Alert tone="error" title="Not deleted">
								{error}
							</Alert>
						</div>
					)}
					<div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
						<Button
							variant="secondary"
							onClick={() => dialog.current?.close()}
							disabled={busy}
						>
							Keep it
						</Button>
						<Button
							variant="danger"
							icon={TrashIcon}
							loading={busy}
							loadingText="Deleting recording..."
							onClick={confirm}
						>
							Delete now
						</Button>
					</div>
				</div>
			</dialog>
		</>
	);
}
