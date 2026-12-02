import { describe, expect, it } from "vitest";
import { fileVerdict } from "../src/server/file-rules";
import { inspectMp4, type RangeReader } from "../src/server/mp4";

const ascii = (s: string) => new TextEncoder().encode(s);

function concat(...parts: Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

function u32(n: number): Uint8Array {
	const b = new Uint8Array(4);
	new DataView(b.buffer).setUint32(0, n);
	return b;
}

function u64(n: number): Uint8Array {
	const b = new Uint8Array(8);
	new DataView(b.buffer).setBigUint64(0, BigInt(n));
	return b;
}

const box = (type: string, ...payload: Uint8Array[]) => {
	const body = concat(...payload);
	return concat(u32(8 + body.length), ascii(type), body);
};

const ftyp = (brand: string) =>
	box("ftyp", ascii(brand), u32(0), ascii("isom"));

/** mvhd with the given version, timescale and duration. */
const mvhd = (version: 0 | 1, timescale: number, duration: number) =>
	version === 0
		? box(
				"mvhd",
				u32(0),
				u32(0),
				u32(0),
				u32(timescale),
				u32(duration),
				new Uint8Array(80),
			)
		: box(
				"mvhd",
				u32(1 << 24),
				u64(0),
				u64(0),
				u32(timescale),
				u64(duration),
				new Uint8Array(80),
			);

const trak = (handler: string) =>
	box(
		"trak",
		box(
			"mdia",
			box("hdlr", u32(0), u32(0), ascii(handler), new Uint8Array(12)),
		),
	);

/** ftyp, then a media box, then moov at the end, like many screen recordings. */
const file = (moovChildren: Uint8Array[]) =>
	concat(
		ftyp("mp42"),
		box("mdat", new Uint8Array(1000)),
		box("moov", ...moovChildren),
	);

const reader = (bytes: Uint8Array): RangeReader => ({
	size: bytes.length,
	read: async (offset, length) => bytes.slice(offset, offset + length),
});

const LIMITS = { maxFileMb: 500, minMinutes: 2, maxMinutes: 90 };

describe("inspectMp4", () => {
	it("rejects a PDF renamed to .mp4", async () => {
		const pdf = concat(ascii("%PDF-1.7\n"), new Uint8Array(200));
		const info = await inspectMp4(reader(pdf));
		expect(info).toEqual({ ok: false, reason: "not_mp4" });
		expect(fileVerdict(info, pdf.length, LIMITS)).toMatchObject({
			ok: false,
			message: "This file is not a real MP4 or MOV video.",
		});
	});

	it("reads length and tracks from a moov at the end (mvhd version 0)", async () => {
		const info = await inspectMp4(
			reader(file([mvhd(0, 1000, 600_000), trak("vide"), trak("soun")])),
		);
		expect(info).toEqual({
			ok: true,
			durationSec: 600,
			hasVideo: true,
			hasAudio: true,
			isQuickTime: false,
		});
	});

	it("reads length from mvhd version 1", async () => {
		const info = await inspectMp4(
			reader(
				file([mvhd(1, 90_000, 90_000 * 3000), trak("vide"), trak("soun")]),
			),
		);
		expect(info).toMatchObject({ ok: true, durationSec: 3000 });
	});

	it("refuses a file with no sound", async () => {
		const bytes = file([mvhd(0, 1000, 600_000), trak("vide")]);
		const info = await inspectMp4(reader(bytes));
		expect(fileVerdict(info, bytes.length, LIMITS)).toMatchObject({
			ok: false,
			message: "This file has no sound.",
		});
	});

	it("refuses a video longer than the max length", async () => {
		const bytes = file([
			mvhd(0, 1000, 91 * 60 * 1000),
			trak("vide"),
			trak("soun"),
		]);
		const info = await inspectMp4(reader(bytes));
		expect(fileVerdict(info, bytes.length, LIMITS)).toMatchObject({
			ok: false,
			code: "bad_length",
		});
	});
});
