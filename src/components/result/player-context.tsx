import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";
import type { ItemId } from "#/grading/rubric";

type PlayerApi = {
	/** False until a video can play. Timestamps show as plain text then (R11.6). */
	playable: boolean;
	setPlayable: (value: boolean) => void;
	attach: (el: HTMLVideoElement | null) => void;
	/** Jumps the video to a moment and plays it (R11.5). */
	seek: (sec: number) => void;
	/** The rubric row a chart pointed at, with a counter so the same row can flash twice. */
	focused: { id: ItemId; n: number } | null;
	focusItem: (id: ItemId) => void;
};

const PlayerContext = createContext<PlayerApi | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
	const video = useRef<HTMLVideoElement | null>(null);
	const [playable, setPlayable] = useState(false);
	const [focused, setFocused] = useState<PlayerApi["focused"]>(null);

	const attach = useCallback((el: HTMLVideoElement | null) => {
		video.current = el;
	}, []);

	const seek = useCallback((sec: number) => {
		const el = video.current;
		if (!el) return;
		el.currentTime = sec;
		void el.play().catch(() => undefined);
		el.scrollIntoView({ block: "nearest", behavior: "smooth" });
	}, []);

	const focusItem = useCallback(
		(id: ItemId) => setFocused((f) => ({ id, n: (f?.n ?? 0) + 1 })),
		[],
	);

	const api = useMemo(
		() => ({ playable, setPlayable, attach, seek, focused, focusItem }),
		[playable, attach, seek, focused, focusItem],
	);
	return (
		<PlayerContext.Provider value={api}>{children}</PlayerContext.Provider>
	);
}

export function usePlayer(): PlayerApi {
	const api = useContext(PlayerContext);
	if (!api) throw new Error("usePlayer needs a PlayerProvider");
	return api;
}
