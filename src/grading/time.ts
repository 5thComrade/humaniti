/**
 * Video times as text: "m:ss", "mm:ss" or "h:mm:ss".
 * Minutes may pass 59 only when there is no hour part, for example "75:10".
 */
const TIME = /^(?:(\d{1,2}):([0-5]\d)|(\d{1,3})):([0-5]\d)$/;

/** Returns seconds, or null when the text is not a valid time. */
export function parseTime(text: string): number | null {
	const match = TIME.exec(text.trim());
	if (!match) return null;
	const [, hours, minutesWithHours, minutesOnly, seconds] = match;
	if (hours !== undefined) {
		return (
			Number(hours) * 3600 + Number(minutesWithHours) * 60 + Number(seconds)
		);
	}
	return Number(minutesOnly) * 60 + Number(seconds);
}

/** 760 -> "12:40", 3725 -> "1:02:05". */
export function formatTime(totalSec: number): string {
	const sec = Math.max(0, Math.floor(totalSec));
	const h = Math.floor(sec / 3600);
	const m = Math.floor((sec % 3600) / 60);
	const s = String(sec % 60).padStart(2, "0");
	return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
