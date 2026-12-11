import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const API_URL = "https://keyauth.win/api/1.3/";
const PUBLIC_KEY_HEX = "5586b4bc69c7a4b487e4563a4cd96afd39140f919bd31cea7d1c6a1e8439422b";

const appSchema = z.object({
  name: z.string().trim().min(1).max(64),
  ownerId: z.string().trim().min(1).max(32),
  version: z.string().trim().min(1).max(16),
  hash: z.string().trim().max(128).optional(),
});

const unlockSchema = appSchema.extend({
  key: z.string().trim().min(1).max(70),
  hwid: z.string().trim().min(8).max(256),
  code: z.string().trim().max(8).optional(),
});

type AppInput = z.infer<typeof appSchema>;
type UnlockInput = z.infer<typeof unlockSchema>;

export type GateSubscription = {
  name: string;
  expiry: string;
};

export type GateResult = {
  ok: boolean;
  phase: "init" | "license";
  message: string;
  sessionId?: string;
  version?: string;
  users?: string;
  keys?: string;
  online?: string;
  panel?: string;
  username?: string;
  subscriptions?: GateSubscription[];
};

function blankToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function succeeded(value: unknown): boolean {
  return value === true || value === "true";
}

function friendly(message: string): string {
  if (message === "KeyAuth_Invalid") {
    return "This application does not exist. Check the name and owner ID.";
  }
  if (message === "invalidver") {
    return "Version does not match the application in KeyAuth. Set both to the same value, usually 1.0.";
  }
  return message.slice(0, 300);
}

function safePanel(value: unknown): string | undefined {
  const raw = asString(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return undefined;
    if (url.hostname !== "keyauth.cc" && url.hostname !== "keyauth.win") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function readSubscriptions(info: Record<string, unknown> | null): GateSubscription[] | undefined {
  if (!info || !Array.isArray(info.subscriptions)) return undefined;
  const subscriptions = info.subscriptions.flatMap((entry) => {
    const record = asRecord(entry);
    if (!record) return [];
    const name = asString(record.subscription) ?? "subscription";
    const expiry = asString(record.expiry) ?? "";
    return [{ name, expiry }];
  });
  return subscriptions.length > 0 ? subscriptions : undefined;
}

async function signatureOk(raw: string, signature: string | null, timestamp: string | null): Promise<boolean> {
  if (!signature || !timestamp || !/^[0-9a-fA-F]+$/.test(signature)) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return false;
  if (Math.abs(Date.now() / 1000 - seconds) > 120) return false;

  const { createPublicKey, verify } = await import("node:crypto");
  const key = createPublicKey({
    key: Buffer.concat([
      Buffer.from("302a300506032b6570032100", "hex"),
      Buffer.from(PUBLIC_KEY_HEX, "hex"),
    ]),
    format: "der",
    type: "spki",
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

async function postKeyAuth(fields: Record<string, string | undefined>): Promise<
  | { ok: true; raw: string; signature: string | null; timestamp: string | null }
  | { ok: false; message: string }
> {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    if (value) body.set(key, value);
  }

  let response: Response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json, text/plain",
        "User-Agent": "Latch/1.0",
      },
      body,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return { ok: false, message: "Could not reach KeyAuth." };
  }

  if (!response.ok) {
    return { ok: false, message: `KeyAuth did not respond (${response.status}).` };
  }

  return {
    ok: true,
    raw: await response.text(),
    signature: response.headers.get("x-signature-ed25519"),
    timestamp: response.headers.get("x-signature-timestamp"),
  };
}

function fail(phase: "init" | "license", message: string): GateResult {
  return { ok: false, phase, message: friendly(message) };
}

async function readResult(
  phase: "init" | "license",
  posted: Awaited<ReturnType<typeof postKeyAuth>>,
): Promise<{ result: GateResult; record: Record<string, unknown> | null }> {
  if (!posted.ok) return { result: fail(phase, posted.message), record: null };

  const raw = posted.raw.trim();
  if (!raw) return { result: fail(phase, "KeyAuth returned an empty response."), record: null };
  if (raw === "KeyAuth_Invalid") return { result: fail(phase, raw), record: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { result: fail(phase, raw), record: null };
  }

  const record = asRecord(parsed);
  if (!record) return { result: fail(phase, "KeyAuth returned an unreadable response."), record: null };

  const message = asString(record.message) ?? (succeeded(record.success) ? "Accepted." : "KeyAuth rejected the request.");
  if (!succeeded(record.success)) return { result: fail(phase, message), record };

  const signed = await signatureOk(raw, posted.signature, posted.timestamp);
  if (!signed) {
    return {
      result: fail(phase, "KeyAuth's reply could not be verified. Try again."),
      record: null,
    };
  }

  return {
    result: { ok: true, phase, message: friendly(message) },
    record,
  };
}

async function initApp(input: AppInput): Promise<GateResult> {
  const posted = await postKeyAuth({
    type: "init",
    name: input.name,
    ownerid: input.ownerId,
    version: input.version,
    hash: blankToUndefined(input.hash),
  });
  const { result, record } = await readResult("init", posted);
  if (!result.ok || !record) return result;

  const sessionId = asString(record.sessionid);
  if (!sessionId) return fail("init", "KeyAuth did not return a session.");

  const appInfo = asRecord(record.appinfo) ?? asRecord(record.appInfo);
  return {
    ...result,
    sessionId,
    version: appInfo ? asString(appInfo.version) : undefined,
    users: appInfo ? asString(appInfo.numUsers) : undefined,
    keys: appInfo ? asString(appInfo.numKeys) : undefined,
    online: appInfo ? asString(appInfo.numOnlineUsers) : undefined,
    panel: appInfo ? safePanel(appInfo.customerPanelLink) : undefined,
  };
}

async function licenseUser(input: UnlockInput, sessionId: string): Promise<GateResult> {
  const posted = await postKeyAuth({
    type: "license",
    name: input.name,
    ownerid: input.ownerId,
    sessionid: sessionId,
    key: input.key,
    hwid: input.hwid,
    code: blankToUndefined(input.code),
  });
  const { result, record } = await readResult("license", posted);
  if (!result.ok || !record) return result;

  const info = asRecord(record.info);
  return {
    ...result,
    username: info ? asString(info.username) : undefined,
    subscriptions: readSubscriptions(info),
  };
}

export const testConnection = createServerFn({ method: "POST" })
  .validator((input: unknown) => appSchema.parse(input))
  .handler(async ({ data }) => initApp(data));

export const unlockLicense = createServerFn({ method: "POST" })
  .validator((input: unknown) => unlockSchema.parse(input))
  .handler(async ({ data }) => {
    const init = await initApp(data);
    if (!init.ok || !init.sessionId) return init;
    const licensed = await licenseUser(data, init.sessionId);
    return licensed.ok ? { ...licensed, panel: licensed.panel ?? init.panel } : licensed;
  });
