import { z } from "zod";

/** 16 random bytes, base64url: 22 characters, 128 bits (R10.1). */
export function newToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	let text = "";
	for (const b of bytes) text += String.fromCharCode(b);
	return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const TokenSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

/** Salted SHA-256 of the client IP. The Limiter stores only this. */
export async function hashIp(ip: string, salt: string): Promise<string> {
	const data = new TextEncoder().encode(`${salt}:${ip}`);
	const digest = await crypto.subtle.digest("SHA-256", data);
	return [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}
