import { TRIAL_SECONDS } from "./access-rules.js";

// The signed cookie holds only two times: when the trial started and until when access is paid.
// No name, e-mail, card number or phone identifier.
export const ACCESS_COOKIE = "__Host-tc_access";
const YEAR_SECONDS = 365 * 24 * 60 * 60;
const COOKIE_SECONDS = 400 * 24 * 60 * 60;
const encoder = new TextEncoder();
const EMPTY = Object.freeze({ trialStartedAt: null, paidUntil: null });

const key = (secret) => crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const signed = (body) => encoder.encode("tachocommand:access:" + body);
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const time = (text) => text === "0" ? null : Number(text);

export async function createAccessToken(secret, state) {
  const body = `1.${state.trialStartedAt ?? 0}.${state.paidUntil ?? 0}`;
  return body + "." + hex(new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), signed(body))));
}

/** A missing, damaged or foreign cookie is the same as none. */
export async function readAccessState(secret, cookieHeader) {
  const value = String(cookieHeader ?? "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(ACCESS_COOKIE + "="))?.slice(ACCESS_COOKIE.length + 1);
  const match = /^(1\.(\d{1,12})\.(\d{1,12}))\.([0-9a-f]{64})$/.exec(value ?? "");
  if (!match) return EMPTY;
  const signature = Uint8Array.from(match[4].match(/../g), (pair) => Number.parseInt(pair, 16));
  if (!await crypto.subtle.verify("HMAC", await key(secret), signature, signed(match[1]))) return EMPTY;
  return { trialStartedAt: time(match[2]), paidUntil: time(match[3]) };
}

export function describeAccess(state, now) {
  if (state.paidUntil > now) return { status: "licensed", expiresAt: state.paidUntil };
  if (state.trialStartedAt === null) return { status: state.paidUntil ? "expired" : "not_started" };
  const expiresAt = state.trialStartedAt + TRIAL_SECONDS;
  return expiresAt > now ? { status: "active", expiresAt } : { status: "expired" };
}

/** Returns null for an unknown action. The start of a trial never moves. */
export function applyAccessAction(state, action, now) {
  if (action === "start") return state.trialStartedAt === null ? { ...state, trialStartedAt: now } : state;
  // Test address only: no money moves and nothing is sold.
  if (action === "test_buy") return { ...state, paidUntil: now + YEAR_SECONDS };
  if (action === "test_expire") return { trialStartedAt: now - TRIAL_SECONDS, paidUntil: null };
  if (action === "test_reset") return EMPTY;
  return null;
}

export const accessCookie = (token) =>
  `${ACCESS_COOKIE}=${token}; Path=/; Max-Age=${COOKIE_SECONDS}; Secure; HttpOnly; SameSite=Lax`;

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

export async function handleAccessRequest(request, { mode, secret, now, readAction }) {
  if (mode !== "preview") return json({ status: "open_beta" });
  if (!secret || secret.length < 32) return json({ status: "unavailable" }, 503);
  const state = await readAccessState(secret, request.headers.get("cookie"));
  if (request.method === "GET") return json(describeAccess(state, now));
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "forbidden" }, 403);
  const next = applyAccessAction(state, await readAction(), now);
  if (!next) return json({ error: "bad_request" }, 400);
  return json(describeAccess(next, now), 200, { "set-cookie": accessCookie(await createAccessToken(secret, next)) });
}
