import { n as TSS_SERVER_FUNCTION, t as createServerFn } from "./ssr.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/keyauth-BgScLjkr.js
var createServerRpc = (serverFnMeta, splitImportFn) => {
	const url = "/_serverFn/" + serverFnMeta.id;
	return Object.assign(splitImportFn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var API_URL = "https://keyauth.win/api/1.3/";
var PUBLIC_KEY_HEX = "5586b4bc69c7a4b487e4563a4cd96afd39140f919bd31cea7d1c6a1e8439422b";
var appSchema = object({
	name: string().trim().min(1).max(64),
	ownerId: string().trim().min(1).max(32),
	version: string().trim().min(1).max(16),
	hash: string().trim().max(128).optional()
});
var unlockSchema = appSchema.extend({
	key: string().trim().min(1).max(70),
	hwid: string().trim().min(8).max(256),
	code: string().trim().max(8).optional()
});
function blankToUndefined(value) {
	const trimmed = value?.trim();
	return trimmed ? trimmed : void 0;
}
function asRecord(value) {
	if (value && typeof value === "object" && !Array.isArray(value)) return value;
	return null;
}
function asString(value) {
	if (typeof value === "string" && value.trim()) return value.trim();
	if (typeof value === "number" && Number.isFinite(value)) return String(value);
}
function succeeded(value) {
	return value === true || value === "true";
}
function friendly(message) {
	if (message === "KeyAuth_Invalid") return "This application does not exist. Check the name and owner ID.";
	if (message === "invalidver") return "Version does not match the application in KeyAuth. Set both to the same value, usually 1.0.";
	return message.slice(0, 300);
}
function safePanel(value) {
	const raw = asString(value);
	if (!raw) return void 0;
	try {
		const url = new URL(raw);
		if (url.protocol !== "https:") return void 0;
		if (url.hostname !== "keyauth.cc" && url.hostname !== "keyauth.win") return void 0;
		return url.toString();
	} catch {
		return;
	}
}
function readSubscriptions(info) {
	if (!info || !Array.isArray(info.subscriptions)) return void 0;
	const subscriptions = info.subscriptions.flatMap((entry) => {
		const record = asRecord(entry);
		if (!record) return [];
		return [{
			name: asString(record.subscription) ?? "subscription",
			expiry: asString(record.expiry) ?? ""
		}];
	});
	return subscriptions.length > 0 ? subscriptions : void 0;
}
async function signatureOk(raw, signature, timestamp) {
	if (!signature || !timestamp || !/^[0-9a-fA-F]+$/.test(signature)) return false;
	const seconds = Number(timestamp);
	if (!Number.isFinite(seconds)) return false;
	if (Math.abs(Date.now() / 1e3 - seconds) > 120) return false;
	const { createPublicKey, verify } = await import("node:crypto");
	const key = createPublicKey({
		key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(PUBLIC_KEY_HEX, "hex")]),
		format: "der",
		type: "spki"
	});
	const sig = Buffer.from(signature, "hex");
	const bodies = [raw];
	try {
		const compact = JSON.stringify(JSON.parse(raw));
		if (compact !== raw) bodies.push(compact);
	} catch {
		return false;
	}
	return bodies.some((body) => {
		try {
			return verify(null, Buffer.from(timestamp + body), key, sig);
		} catch {
			return false;
		}
	});
}
async function postKeyAuth(fields) {
	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(fields)) if (value) body.set(key, value);
	let response;
	try {
		response = await fetch(API_URL, {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
				Accept: "application/json, text/plain",
				"User-Agent": "Latch/1.0"
			},
			body,
			signal: AbortSignal.timeout(2e4)
		});
	} catch {
		return {
			ok: false,
			message: "Could not reach KeyAuth."
		};
	}
	if (!response.ok) return {
		ok: false,
		message: `KeyAuth did not respond (${response.status}).`
	};
	return {
		ok: true,
		raw: await response.text(),
		signature: response.headers.get("x-signature-ed25519"),
		timestamp: response.headers.get("x-signature-timestamp")
	};
}
function fail(phase, message) {
	return {
		ok: false,
		phase,
		message: friendly(message)
	};
}
async function readResult(phase, posted) {
	if (!posted.ok) return {
		result: fail(phase, posted.message),
		record: null
	};
	const raw = posted.raw.trim();
	if (!raw) return {
		result: fail(phase, "KeyAuth returned an empty response."),
		record: null
	};
	if (raw === "KeyAuth_Invalid") return {
		result: fail(phase, raw),
		record: null
	};
	let parsed;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return {
			result: fail(phase, raw),
			record: null
		};
	}
	const record = asRecord(parsed);
	if (!record) return {
		result: fail(phase, "KeyAuth returned an unreadable response."),
		record: null
	};
	const message = asString(record.message) ?? (succeeded(record.success) ? "Accepted." : "KeyAuth rejected the request.");
	if (!succeeded(record.success)) return {
		result: fail(phase, message),
		record
	};
	if (!await signatureOk(raw, posted.signature, posted.timestamp)) return {
		result: fail(phase, "KeyAuth's reply could not be verified. Try again."),
		record: null
	};
	return {
		result: {
			ok: true,
			phase,
			message: friendly(message)
		},
		record
	};
}
async function initApp(input) {
	const { result, record } = await readResult("init", await postKeyAuth({
		type: "init",
		name: input.name,
		ownerid: input.ownerId,
		version: input.version,
		hash: blankToUndefined(input.hash)
	}));
	if (!result.ok || !record) return result;
	const sessionId = asString(record.sessionid);
	if (!sessionId) return fail("init", "KeyAuth did not return a session.");
	const appInfo = asRecord(record.appinfo) ?? asRecord(record.appInfo);
	return {
		...result,
		sessionId,
		version: appInfo ? asString(appInfo.version) : void 0,
		users: appInfo ? asString(appInfo.numUsers) : void 0,
		keys: appInfo ? asString(appInfo.numKeys) : void 0,
		online: appInfo ? asString(appInfo.numOnlineUsers) : void 0,
		panel: appInfo ? safePanel(appInfo.customerPanelLink) : void 0
	};
}
async function licenseUser(input, sessionId) {
	const { result, record } = await readResult("license", await postKeyAuth({
		type: "license",
		name: input.name,
		ownerid: input.ownerId,
		sessionid: sessionId,
		key: input.key,
		hwid: input.hwid,
		code: blankToUndefined(input.code)
	}));
	if (!result.ok || !record) return result;
	const info = asRecord(record.info);
	return {
		...result,
		username: info ? asString(info.username) : void 0,
		subscriptions: readSubscriptions(info)
	};
}
var testConnection_createServerFn_handler = createServerRpc({
	id: "3718a1cd3f168ec770ca1a8320a703999b82c142378966ebce0d304a1aaaf53f",
	name: "testConnection",
	filename: "src/lib/keyauth.ts"
}, (opts) => testConnection.__executeServer(opts));
var testConnection = createServerFn({ method: "POST" }).validator((input) => appSchema.parse(input)).handler(testConnection_createServerFn_handler, async ({ data }) => initApp(data));
var unlockLicense_createServerFn_handler = createServerRpc({
	id: "077e2ea8e3d75f8c933e86d79074e50bff62247a6e3f325637f20cf06bc86d64",
	name: "unlockLicense",
	filename: "src/lib/keyauth.ts"
}, (opts) => unlockLicense.__executeServer(opts));
var unlockLicense = createServerFn({ method: "POST" }).validator((input) => unlockSchema.parse(input)).handler(unlockLicense_createServerFn_handler, async ({ data }) => {
	const init = await initApp(data);
	if (!init.ok || !init.sessionId) return init;
	const licensed = await licenseUser(data, init.sessionId);
	return licensed.ok ? {
		...licensed,
		panel: licensed.panel ?? init.panel
	} : licensed;
});
//#endregion
export { testConnection_createServerFn_handler, unlockLicense_createServerFn_handler };
