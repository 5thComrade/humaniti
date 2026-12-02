import { formatTime } from "../grading/time";
import type { Mp4Info } from "./mp4";

export type FileLimits = {
	maxFileMb: number;
	minMinutes: number;
	maxMinutes: number;
};

export type FileVerdict =
	| { ok: true; durationSec: number; mimeType: "video/mp4" | "video/quicktime" }
	| { ok: false; code: string; message: string };

/** Turns the header facts into accept or reject, with the user's message (R3). */
export function fileVerdict(
	info: Mp4Info,
	sizeBytes: number,
	limits: FileLimits,
): FileVerdict {
	if (sizeBytes > limits.maxFileMb * 1024 * 1024) {
		return {
			ok: false,
			code: "too_big",
			message: `This file is over the ${limits.maxFileMb} MB limit.`,
		};
	}
	if (!info.ok) {
		if (info.reason === "not_mp4") {
			return {
				ok: false,
				code: "not_video",
				message: "This file is not a real MP4 or MOV video.",
			};
		}
		return {
			ok: false,
			code: "no_length",
			message:
				"We could not read this video's length. Export it again as MP4 and retry.",
		};
	}
	const { durationSec } = info;
	if (
		durationSec < limits.minMinutes * 60 ||
		durationSec > limits.maxMinutes * 60
	) {
		return {
			ok: false,
			code: "bad_length",
			message: `This video is ${formatTime(durationSec)} long. Videos must be ${limits.minMinutes} to ${limits.maxMinutes} minutes.`,
		};
	}
	if (!info.hasVideo)
		return {
			ok: false,
			code: "no_picture",
			message: "This file has no picture.",
		};
	if (!info.hasAudio)
		return { ok: false, code: "no_sound", message: "This file has no sound." };
	return {
		ok: true,
		durationSec,
		mimeType: info.isQuickTime ? "video/quicktime" : "video/mp4",
	};
}
