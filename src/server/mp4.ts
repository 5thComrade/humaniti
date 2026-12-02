/**
 * A small MP4 / MOV box reader (design section 10). No library.
 * It reads only box headers and the moov box, by range, so the video never sits in memory.
 */

export type RangeReader = {
	size: number;
	read: (offset: number, length: number) => Promise<Uint8Array>;
};

export type Mp4Info =
	| {
			ok: true;
			durationSec: number;
			hasVideo: boolean;
			hasAudio: boolean;
			isQuickTime: boolean;
	  }
	| {
			ok: false;
			reason: "not_mp4" | "no_moov" | "moov_too_big" | "no_duration";
	  };

const MAX_MOOV_BYTES = 32 * 1024 * 1024;
const MAX_TOP_BOXES = 1000;

const BRANDS = new Set([
	"isom",
	"iso2",
	"iso3",
	"iso4",
	"iso5",
	"iso6",
	"iso8",
	"mp41",
	"mp42",
	"avc1",
	"M4V ",
	"qt  ",
	"dash",
	"mmp4",
	"3gp4",
	"3gp5",
	"3g2a",
	"msnv",
]);

const fourCC = (b: Uint8Array, at: number) =>
	String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
const view = (b: Uint8Array) =>
	new DataView(b.buffer, b.byteOffset, b.byteLength);

/** The first box must be ftyp with a known MP4 or QuickTime brand (R3.1). */
export function parseFtyp(head: Uint8Array): {
	ok: boolean;
	isQuickTime: boolean;
} {
	if (head.length < 16 || fourCC(head, 4) !== "ftyp")
		return { ok: false, isQuickTime: false };
	const size = Math.min(view(head).getUint32(0), head.length);
	const brands = [fourCC(head, 8)];
	for (let at = 16; at + 4 <= size; at += 4) brands.push(fourCC(head, at));
	return {
		ok: brands.some((b) => BRANDS.has(b)),
		isQuickTime: brands[0] === "qt  ",
	};
}

type Box = { type: string; start: number; headerSize: number; size: number };

/** Reads one box header at `at` from a buffer. size 0 means "to the end". */
function boxAt(b: Uint8Array, at: number, end: number): Box | null {
	if (at + 8 > end) return null;
	const dv = view(b);
	let size = dv.getUint32(at);
	let headerSize = 8;
	if (size === 1) {
		if (at + 16 > end) return null;
		size = Number(dv.getBigUint64(at + 8));
		headerSize = 16;
	} else if (size === 0) {
		size = end - at;
	}
	if (size < headerSize || at + size > end) return null;
	return { type: fourCC(b, at + 4), start: at, headerSize, size };
}

function children(b: Uint8Array, parent: Box): Box[] {
	const out: Box[] = [];
	const end = parent.start + parent.size;
	let at = parent.start + parent.headerSize;
	while (at < end) {
		const box = boxAt(b, at, end);
		if (!box) break;
		out.push(box);
		at += box.size;
	}
	return out;
}

/** mvhd: version 0 has 32-bit times, version 1 has 64-bit ones. */
function durationFromMvhd(b: Uint8Array, mvhd: Box): number | null {
	const p = mvhd.start + mvhd.headerSize;
	const dv = view(b);
	if (p + 4 > b.length) return null;
	const version = b[p];
	const timescaleAt = version === 1 ? p + 20 : p + 12;
	const durationAt = timescaleAt + 4;
	if (durationAt + (version === 1 ? 8 : 4) > b.length) return null;
	const timescale = dv.getUint32(timescaleAt);
	const duration =
		version === 1
			? Number(dv.getBigUint64(durationAt))
			: dv.getUint32(durationAt);
	if (!timescale || !duration) return null;
	return duration / timescale;
}

/** trak > mdia > hdlr handler type: "vide" or "soun". */
function handlerType(b: Uint8Array, trak: Box): string | null {
	const mdia = children(b, trak).find((c) => c.type === "mdia");
	const hdlr = mdia && children(b, mdia).find((c) => c.type === "hdlr");
	if (!hdlr) return null;
	const at = hdlr.start + hdlr.headerSize + 8;
	return at + 4 <= b.length ? fourCC(b, at) : null;
}

/** Parses a whole moov box held in `moov` (starting at offset 0). */
export function parseMoov(moov: Uint8Array): {
	durationSec: number | null;
	handlers: string[];
} {
	const root = boxAt(moov, 0, moov.length);
	if (!root || root.type !== "moov") return { durationSec: null, handlers: [] };
	const kids = children(moov, root);
	const mvhd = kids.find((c) => c.type === "mvhd");
	return {
		durationSec: mvhd ? durationFromMvhd(moov, mvhd) : null,
		handlers: kids
			.filter((c) => c.type === "trak")
			.map((t) => handlerType(moov, t))
			.filter((h): h is string => h !== null),
	};
}

/** Walks top-level box headers by range until it finds moov, wherever it sits (R3.4). */
export async function inspectMp4(reader: RangeReader): Promise<Mp4Info> {
	const head = await reader.read(0, Math.min(64, reader.size));
	const ftyp = parseFtyp(head);
	if (!ftyp.ok) return { ok: false, reason: "not_mp4" };

	let at = 0;
	for (let i = 0; i < MAX_TOP_BOXES && at + 8 <= reader.size; i++) {
		const header = await reader.read(at, Math.min(16, reader.size - at));
		const box = topBoxHeader(header, reader.size - at);
		if (!box) return { ok: false, reason: "no_moov" };
		if (box.type === "moov") {
			if (box.size > MAX_MOOV_BYTES)
				return { ok: false, reason: "moov_too_big" };
			const moov = parseMoov(await reader.read(at, box.size));
			if (moov.durationSec === null)
				return { ok: false, reason: "no_duration" };
			return {
				ok: true,
				durationSec: moov.durationSec,
				hasVideo: moov.handlers.includes("vide"),
				hasAudio: moov.handlers.includes("soun"),
				isQuickTime: ftyp.isQuickTime,
			};
		}
		at += box.size;
	}
	return { ok: false, reason: "no_moov" };
}

/** A top-level header, read alone. Its size is checked against the bytes left in the file. */
function topBoxHeader(header: Uint8Array, bytesLeft: number): Box | null {
	if (header.length < 8) return null;
	const dv = view(header);
	let size = dv.getUint32(0);
	let headerSize = 8;
	if (size === 1 && header.length >= 16) {
		size = Number(dv.getBigUint64(8));
		headerSize = 16;
	} else if (size === 0) {
		size = bytesLeft;
	}
	if (size < headerSize || size > bytesLeft) return null;
	return { type: fourCC(header, 4), start: 0, headerSize, size };
}
