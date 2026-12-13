import { z } from "zod";

export async function request(url: string, init?: RequestInit) {
	const response = await fetch(url, {
		signal: AbortSignal.timeout(15000),
		...init,
	});
	if (!response.ok) {
		throw new Error(`${new URL(url).hostname} returned ${response.status}`);
	}
	return response;
}

export function post(
	data: unknown,
	headers: Record<string, string> = {},
): RequestInit {
	return {
		method: "POST",
		body: JSON.stringify(data),
		headers: { "content-type": "application/json", ...headers },
	};
}

export async function json<T>(
	url: string,
	schema: z.ZodType<T>,
	init?: RequestInit,
) {
	return schema.parse(await (await request(url, init)).json());
}

export const text = z.coerce.string();
export const number = z.coerce.number();
export const list = z.array;
export const object = z.object;
export const dictionary = z.record(z.string(), z.unknown());
