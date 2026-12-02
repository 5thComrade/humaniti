/**
 * Checks links before the server fetches them (R2.1 to R2.3, design section 9).
 * Only public https hosts, checked again after DNS and at every redirect.
 */

export class LinkError extends Error {
	constructor(
		readonly code: string,
		message: string,
	) {
		super(message);
		this.name = "LinkError";
	}
}

const MAX_REDIRECTS = 3;

/** IPv4 ranges a server must never call: private, loopback, link-local, shared, reserved. */
const BLOCKED_V4: [string, number][] = [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
];

function v4ToInt(ip: string): number | null {
	const parts = ip.split(".");
	if (parts.length !== 4) return null;
	let n = 0;
	for (const p of parts) {
		if (!/^\d{1,3}$/.test(p)) return null;
		const v = Number(p);
		if (v > 255) return null;
		n = n * 256 + v;
	}
	return n;
}

function inV4Range(ip: number, base: string, bits: number): boolean {
	const b = v4ToInt(base) ?? 0;
	const size = 2 ** (32 - bits);
	return ip >= b && ip < b + size;
}

/** Expands an IPv6 address to 8 groups of 16 bits. Null when it is not valid. */
function v6Groups(ip: string): number[] | null {
	let text = ip.toLowerCase();
	let tail: number[] = [];
	// An IPv4 tail, as in ::ffff:10.0.0.1, becomes the last 2 groups.
	const withV4 = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(text);
	if (withV4) {
		const v4 = v4ToInt(withV4[2]);
		if (v4 === null) return null;
		tail = [v4 >>> 16, v4 & 0xffff];
		text = withV4[1].endsWith("::") ? withV4[1] : withV4[1].slice(0, -1);
	}
	const halves = text.split("::");
	if (halves.length > 2) return null;
	const read = (s: string) => (s === "" ? [] : s.split(":"));
	const head = read(halves[0]);
	const rest = halves.length === 2 ? read(halves[1]) : [];
	const want = 8 - tail.length;
	const missing = want - head.length - rest.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
	const words = [
		...head,
		...Array(halves.length === 2 ? missing : 0).fill("0"),
		...rest,
	];
	const groups: number[] = [];
	for (const w of words) {
		if (!/^[0-9a-f]{1,4}$/.test(w)) return null;
		groups.push(Number.parseInt(w, 16));
	}
	return [...groups, ...tail];
}

export function isBlockedIp(ip: string): boolean {
	const v4 = v4ToInt(ip);
	if (v4 !== null) {
		return (
			v4 === 0xffffffff ||
			BLOCKED_V4.some(([base, bits]) => inV4Range(v4, base, bits))
		);
	}
	const g = v6Groups(ip.replace(/^\[|\]$/g, ""));
	if (!g) return true; // Not a valid address: refuse.
	const allZero = (from: number, to: number) =>
		g.slice(from, to).every((x) => x === 0);
	if (allZero(0, 8)) return true; // ::
	if (allZero(0, 7) && g[7] === 1) return true; // ::1
	if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
	if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
	if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
	if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
	if (g[0] === 0x0100 && allZero(1, 4)) return true; // 100::/64 discard
	// IPv4 inside IPv6: ::ffff:a.b.c.d and 64:ff9b::a.b.c.d. Check the IPv4 part.
	const mapped = allZero(0, 5) && g[5] === 0xffff;
	const nat64 = g[0] === 0x64 && g[1] === 0xff9b && allZero(2, 6);
	if (mapped || nat64) {
		const inner = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
		return isBlockedIp(inner);
	}
	return false;
}

const isIpLiteral = (host: string) =>
	v4ToInt(host) !== null || host.startsWith("[");

/** Shape checks with no network: https, no login, normal port, a public-looking host (R2.1). */
export function checkLinkShape(raw: string): URL {
	let url: URL;
	try {
		url = new URL(raw.trim());
	} catch {
		throw new LinkError("bad_url", "This is not a valid link.");
	}
	if (url.protocol !== "https:")
		throw new LinkError("not_https", "Only https links work.");
	if (url.username || url.password)
		throw new LinkError(
			"bad_url",
			"Links with a login in them are not allowed.",
		);
	if (url.port && url.port !== "443")
		throw new LinkError(
			"bad_port",
			"Only links on the normal https port work.",
		);
	const host = url.hostname.toLowerCase();
	if (isIpLiteral(host)) {
		if (isBlockedIp(host))
			throw new LinkError(
				"private_host",
				"This link points to a private or local address.",
			);
	} else if (
		!host.includes(".") ||
		host === "localhost" ||
		/\.(localhost|local|internal|lan|home|corp|intranet)$/.test(host)
	) {
		throw new LinkError(
			"private_host",
			"This link points to a private or local address.",
		);
	}
	return url;
}

type DnsAnswer = { Answer?: { type: number; data: string }[] };

/** Resolves A and AAAA with DNS over HTTPS. Refuses if any answer is private (R2.2). */
export async function checkHostDns(
	host: string,
	fetcher: typeof fetch = fetch,
): Promise<void> {
	if (isIpLiteral(host)) return; // Already checked by shape.
	const lookups = await Promise.all(
		["A", "AAAA"].map(async (type) => {
			const res = await fetcher(
				`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
				{ headers: { accept: "application/dns-json" } },
			);
			if (!res.ok)
				throw new LinkError(
					"dns_failed",
					"We could not look up this link's address. Try again.",
				);
			const data = (await res.json()) as DnsAnswer;
			return (data.Answer ?? [])
				.filter((a) => a.type === 1 || a.type === 28)
				.map((a) => a.data);
		}),
	);
	const ips = lookups.flat();
	if (ips.length === 0)
		throw new LinkError("no_host", "This link's address does not exist.");
	if (ips.some(isBlockedIp))
		throw new LinkError(
			"private_host",
			"This link points to a private or local address.",
		);
}

/** GET with manual redirects. Every hop passes the same checks, at most 3 hops (R2.3). */
export async function guardedFetch(
	raw: string,
	init: RequestInit = {},
): Promise<Response> {
	let url = checkLinkShape(raw);
	for (let hop = 0; ; hop++) {
		await checkHostDns(url.hostname);
		const res = await fetch(url.toString(), { ...init, redirect: "manual" });
		if (res.status < 300 || res.status >= 400) return res;
		const next = res.headers.get("location");
		if (!next) return res;
		if (hop >= MAX_REDIRECTS)
			throw new LinkError(
				"too_many_redirects",
				"This link redirects too many times.",
			);
		url = checkLinkShape(new URL(next, url).toString());
	}
}
