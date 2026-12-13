import assert from "node:assert/strict";
import test from "node:test";
import {
	BlaBlaLinkClient,
	BlaBlaLinkError,
	blablaOrNull,
	obfuscateCdnPath,
} from "../dist/index.js";

test("obfuscateCdnPath produces deterministic hashed segments", () => {
	const out = obfuscateCdnPath("/characters/c010_00.png");
	assert.match(out, /^[a-z]{2}-\d{2}\/[0-9a-f]{32}\.png$/);
	assert.equal(out, obfuscateCdnPath("characters/c010_00.png"));
});

test("blablaOrNull returns null for BlaBlaLinkError and rethrows others", async () => {
	const res = await blablaOrNull(
		Promise.reject(new BlaBlaLinkError(300001, "expired")),
	);
	assert.equal(res, null);

	await assert.rejects(
		() => blablaOrNull(Promise.reject(new TypeError("network"))),
		TypeError,
	);
});

test("BlaBlaLinkClient instantiates with or without options", () => {
	const pub = new BlaBlaLinkClient();
	const authed = new BlaBlaLinkClient({
		cookie: "game_token=abc",
		intlOpenId: "12345",
	});
	assert.equal(typeof pub.searchUser, "function");
	assert.equal(typeof authed.getRoster, "function");
});
