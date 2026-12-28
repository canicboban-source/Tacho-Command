import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { accessCopy } from "../lib/access-copy.js";
import { ACCESS_MODE } from "../lib/access-mode.js";
import { accessAt, accessRules, readCachedAccess, remainingLabel, TRIAL_SECONDS, writeCachedAccess } from "../lib/access-rules.js";
import { ACCESS_COOKIE, createAccessToken, handleAccessRequest, readAccessState } from "../lib/access-server.js";

const SECRET = "s".repeat(64), URL_ = "https://preview.example/api/access", NOW = 1_800_000_000, DAY = 86400;

async function call({ action, cookie, now = NOW, mode = "preview", secret = SECRET, origin = "https://preview.example" } = {}) {
  const headers = { ...(cookie ? { cookie } : {}), ...(action ? { origin } : {}) };
  const response = await handleAccessRequest(new Request(URL_, { method: action ? "POST" : "GET", headers }), { mode, secret, now, readAction: async () => action });
  return { code: response.status, body: await response.json(), set: response.headers.get("set-cookie"), cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

test("open beta answers without a secret or cookie, whatever is asked", async () => {
  assert.equal(ACCESS_MODE, "open_beta");
  for (const action of [undefined, "start", "test_buy", "test_expire"]) {
    const { code, body, set } = await call({ action, mode: "open_beta", secret: null });
    assert.deepEqual([code, body, set], [200, { status: "open_beta" }, null]);
  }
  assert.deepEqual(accessRules("open_beta"), { use: true, files: true });
});

test("the trial lasts exactly three days and its start cannot be moved", async () => {
  assert.deepEqual((await call()).body, { status: "not_started" });
  const started = await call({ action: "start" });
  assert.deepEqual(started.body, { status: "active", expiresAt: NOW + 3 * DAY });
  const again = await call({ action: "start", cookie: started.cookie, now: NOW + 2 * DAY });
  assert.equal(again.body.expiresAt, NOW + 3 * DAY);
  assert.equal((await call({ cookie: started.cookie, now: NOW + 3 * DAY - 1 })).body.status, "active");
  assert.deepEqual((await call({ cookie: started.cookie, now: NOW + 3 * DAY })).body, { status: "expired" });
  const late = await call({ action: "start", cookie: started.cookie, now: NOW + 4 * DAY });
  assert.deepEqual(late.body, { status: "expired" });
});

test("a test purchase opens twelve months, then access ends again", async () => {
  const started = await call({ action: "start" });
  const paid = await call({ action: "test_buy", cookie: started.cookie, now: NOW + 5 * DAY });
  assert.deepEqual(paid.body, { status: "licensed", expiresAt: NOW + 370 * DAY });
  assert.equal((await call({ cookie: paid.cookie, now: NOW + 370 * DAY })).body.status, "expired");
  const direct = await call({ action: "test_buy" });
  assert.equal((await call({ cookie: direct.cookie, now: NOW + 366 * DAY })).body.status, "expired");
});

test("a changed, foreign or missing cookie gives nothing", async () => {
  const token = await createAccessToken(SECRET, { trialStartedAt: NOW, paidUntil: null });
  const none = { trialStartedAt: null, paidUntil: null };
  assert.deepEqual(await readAccessState(SECRET, `a=b; ${ACCESS_COOKIE}=${token}`), { trialStartedAt: NOW, paidUntil: null });
  const forged = token.replace(".0.", `.${NOW + 999 * DAY}.`);
  assert.notEqual(forged, token);
  for (const value of [forged, await createAccessToken("x".repeat(64), { trialStartedAt: null, paidUntil: NOW + DAY }), "", "1.2.3", token + "0"]) {
    assert.deepEqual(await readAccessState(SECRET, `${ACCESS_COOKIE}=${value}`), none);
  }
  assert.deepEqual(await readAccessState(SECRET, null), none);
});

test("the server refuses other sites, unknown actions and a missing secret", async () => {
  assert.equal((await call({ action: "start", origin: "https://evil.example" })).code, 403);
  for (const action of ["licensed", 7, null, { status: "licensed" }]) {
    const headers = { origin: "https://preview.example" };
    const response = await handleAccessRequest(new Request(URL_, { method: "POST", headers }), { mode: "preview", secret: SECRET, now: NOW, readAction: async () => action });
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("set-cookie"), null);
  }
  for (const secret of [null, "", "short"]) assert.equal((await call({ secret })).code, 503);
  const { set } = await call({ action: "start" });
  assert.match(set, /^__Host-tc_access=1\.\d+\.0\.[0-9a-f]{64}; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Lax$/);
});

test("files need full access and an unknown state stays locked", () => {
  assert.deepEqual(accessRules("licensed"), { use: true, files: true });
  for (const status of ["not_started", "active"]) assert.deepEqual(accessRules(status), { use: true, files: false });
  for (const status of ["expired", "loading", "unavailable", "toString", undefined]) assert.deepEqual(accessRules(status), { use: false, files: false });
});

test("access ends by the clock and the saved state survives only when readable", () => {
  const active = { status: "active", expiresAt: NOW };
  assert.equal(accessAt(active, NOW * 1000 - 1).status, "active");
  assert.equal(accessAt(active, NOW * 1000).status, "expired");
  assert.equal(accessAt({ status: "licensed" }, 0).status, "expired");
  const map = new Map(), storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.equal(readCachedAccess(storage), null);
  writeCachedAccess({ ...active, pendingStart: true }, storage);
  assert.deepEqual(readCachedAccess(storage), { ...active, pendingStart: true });
  for (const bad of ["{", "[]", '{"status":"open_beta"}', '{"status":"licensed"}', '{"status":"active","expiresAt":"9"}']) {
    storage.setItem([...map.keys()][0], bad);
    assert.equal(readCachedAccess(storage), null);
  }
  assert.equal(remainingLabel(NOW + TRIAL_SECONDS, NOW * 1000), "3 d 0 h");
  assert.equal(remainingLabel(NOW + 3 * 3600 + 60, NOW * 1000), "3 h 1 min");
  assert.equal(remainingLabel(NOW, NOW * 1000 + 5), "0 min");
});

test("all seven languages state the same offer and mark the test purchase", () => {
  assert.deepEqual(Object.keys(accessCopy).sort(), ["bg", "de", "en", "hu", "ro", "ru", "sr"]);
  const keys = Object.keys(accessCopy.sr).sort();
  for (const copy of Object.values(accessCopy)) {
    assert.deepEqual(Object.keys(copy).sort(), keys);
    assert.match(copy.offer, /9[.,]99/);
    assert.match(copy.renew, /12/);
    assert.match(copy.active, /\{left\}/);
    assert.match(copy.licensed, /\{date\}/);
    assert.equal(copy.points.length, 3);
  }
});

test("production hosting cannot be built with the preview access", async () => {
  const [vite, production] = await Promise.all(["../vite.config.ts", "../.github/workflows/cloudflare-production-deploy.yml"].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  assert.match(vite, /accessMode === "preview" && useIndependentCloudflareHosting\) throw/);
  assert.doesNotMatch(production, /TACHO_ACCESS_MODE/);
});
