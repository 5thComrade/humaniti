import { describe, expect, it } from "vitest";
import {
	checkHostDns,
	checkLinkShape,
	isBlockedIp,
	LinkError,
} from "../src/server/link-guard";

describe("isBlockedIp", () => {
	it("refuses private, loopback, link-local and reserved IPv4", () => {
		const blocked = [
			"10.1.2.3",
			"127.0.0.1",
			"169.254.169.254",
			"172.16.0.1",
			"172.31.255.255",
			"192.168.1.1",
			"100.64.0.1",
			"0.0.0.0",
			"224.0.0.1",
			"255.255.255.255",
		];
		expect(blocked.filter((ip) => !isBlockedIp(ip))).toEqual([]);
	});

	it("refuses private and mapped IPv6", () => {
		const blocked = [
			"::1",
			"::",
			"fe80::1",
			"fc00::1",
			"fd12:3456::1",
			"ff02::1",
			"::ffff:127.0.0.1",
			"::ffff:10.0.0.1",
			"64:ff9b::192.168.0.1",
			"2001:db8::1",
			"not-an-ip",
		];
		expect(blocked.filter((ip) => !isBlockedIp(ip))).toEqual([]);
	});

	it("allows public addresses", () => {
		const open = [
			"8.8.8.8",
			"1.1.1.1",
			"172.32.0.1",
			"2606:4700:4700::1111",
			"::ffff:8.8.8.8",
		];
		expect(open.filter(isBlockedIp)).toEqual([]);
	});
});

describe("checkLinkShape", () => {
	const code = (url: string) => {
		try {
			checkLinkShape(url);
			return "ok";
		} catch (err) {
			return err instanceof LinkError ? err.code : "other";
		}
	};

	it("accepts a normal https file link", () => {
		expect(code("https://example.com/class.mp4")).toBe("ok");
	});

	it("refuses http, logins, odd ports and local hosts", () => {
		expect(
			[
				"http://example.com/a.mp4",
				"https://user:pass@example.com/a.mp4",
				"https://example.com:8443/a.mp4",
				"https://127.0.0.1/x.mp4",
				"https://[::1]/x.mp4",
				"https://localhost/x.mp4",
				"https://nas.local/x.mp4",
				"not a link",
			].map(code),
		).toEqual([
			"not_https",
			"bad_url",
			"bad_port",
			"private_host",
			"private_host",
			"private_host",
			"private_host",
			"bad_url",
		]);
	});
});

describe("checkHostDns", () => {
	const dns = (ips: string[]) =>
		(async (input: RequestInfo | URL) => {
			const isAaaa = String(input).includes("type=AAAA");
			const answer = ips
				.filter((ip) => ip.includes(":") === isAaaa)
				.map((data) => ({ type: isAaaa ? 28 : 1, data }));
			return Response.json({ Answer: answer });
		}) as typeof fetch;

	it("refuses a public name that resolves to a private address", async () => {
		await expect(
			checkHostDns("evil.example", dns(["8.8.8.8", "10.0.0.5"])),
		).rejects.toMatchObject({ code: "private_host" });
	});

	it("allows a name with only public addresses", async () => {
		await expect(
			checkHostDns("good.example", dns(["93.184.216.34"])),
		).resolves.toBeUndefined();
	});
});
