import { VideoOffIcon } from "@animateicons/react/lucide";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayer } from "./player-context";

type Link = { url: string; expiresAt: number };

/**
 * Plays the recording from a short-lived signed link (R11.3).
 * Gets a new link before it expires, or on a load error, and keeps the play position (R11.4).
 */
export function VideoPlayer({ token }: { token: string }) {
	const { attach, setPlayable } = usePlayer();
	const el = useRef<HTMLVideoElement | null>(null);
	const [link, setLink] = useState<Link | null>(null);
	const [state, setState] = useState<
		"loading" | "ready" | "cannot_play" | "missing"
	>("loading");
	const retriedAfterError = useRef(false);

	const fetchLink = useCallback(async () => {
		const res = await fetch(
			`/api/jobs/${encodeURIComponent(token)}/video-url`,
			{ cache: "no-store" },
		);
		if (!res.ok) {
			setState("missing");
			return;
		}
		const data = (await res.json()) as { url: string; expiresAt: string };
		setLink({ url: data.url, expiresAt: Date.parse(data.expiresAt) });
	}, [token]);

	useEffect(() => {
		void fetchLink();
	}, [fetchLink]);

	// Refresh a minute before the link expires.
	useEffect(() => {
		if (!link) return;
		const wait = Math.max(5_000, link.expiresAt - Date.now() - 60_000);
		const timer = setTimeout(() => void fetchLink(), wait);
		return () => clearTimeout(timer);
	}, [link, fetchLink]);

	// Swapping the link keeps the position and play state.
	useEffect(() => {
		const v = el.current;
		if (!v || !link) return;
		const at = v.currentTime;
		const wasPlaying = !v.paused;
		v.src = link.url;
		if (at > 0) v.currentTime = at;
		if (wasPlaying) void v.play().catch(() => undefined);
	}, [link]);

	const onError = () => {
		const code = el.current?.error?.code;
		// 4 = the browser can't decode this file, for example some MOV codecs.
		if (code === 4 && retriedAfterError.current) {
			setState("cannot_play");
			setPlayable(false);
			return;
		}
		// Most other errors are an expired link. Try one fresh link.
		retriedAfterError.current = true;
		void fetchLink();
	};

	if (state === "missing") {
		return (
			<Note>
				The recording is no longer stored, so it can't be played. The full
				result stays below.
			</Note>
		);
	}

	return (
		<div>
			{/* biome-ignore lint/a11y/useMediaCaption: class recordings have no caption track. */}
			<video
				ref={(v) => {
					el.current = v;
					attach(v);
				}}
				controls
				preload="metadata"
				playsInline
				onLoadedMetadata={() => {
					retriedAfterError.current = false;
					setState("ready");
					setPlayable(true);
				}}
				onError={onError}
				className={
					state === "cannot_play"
						? "hidden"
						: "aspect-video w-full rounded-xl bg-ink"
				}
			/>
			{state === "cannot_play" && (
				<Note>
					Your browser can't play this file. Every result and timestamp below
					still holds. Open the recording in a desktop player to check a moment.
				</Note>
			)}
		</div>
	);
}

function Note({ children }: { children: string }) {
	return (
		<div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl bg-ground px-6 text-center ring-1 ring-line">
			<VideoOffIcon size={24} aria-hidden className="inline-flex text-ink-2" />
			<p className="max-w-[48ch] text-[14px] text-ink-2">{children}</p>
		</div>
	);
}
