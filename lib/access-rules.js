export const TRIAL_SECONDS = 3 * 24 * 60 * 60;
export const ACCESS_CACHE_KEY = "tachocommand.access.v1";

const RULES = Object.freeze({
  open_beta: Object.freeze({ use: true, files: true }),
  licensed: Object.freeze({ use: true, files: true }),
  not_started: Object.freeze({ use: true, files: false }),
  active: Object.freeze({ use: true, files: false }),
});
const LOCKED = Object.freeze({ use: false, files: false });

/** use: connect, read and view. files: save DDD, export CSV and open a DDD. Unknown states stay locked. */
export const accessRules = (status) => Object.hasOwn(RULES, status) ? RULES[status] : LOCKED;

/** A running trial or paid year ends by the clock, without waiting for the server. */
export function accessAt(access, nowMs) {
  if ((access.status === "active" || access.status === "licensed") && !(access.expiresAt * 1000 > nowMs)) {
    return { ...access, status: "expired" };
  }
  return access;
}

export function remainingLabel(expiresAt, nowMs) {
  const minutes = Math.max(0, Math.ceil((expiresAt * 1000 - nowMs) / 60000));
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${days} d ${hours} h`;
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function readCachedAccess(storage = browserStorage()) {
  try {
    const value = JSON.parse(storage?.getItem(ACCESS_CACHE_KEY) ?? "null");
    if (!value || typeof value !== "object") return null;
    if (value.status === "not_started" || value.status === "expired") return { status: value.status };
    if ((value.status === "active" || value.status === "licensed") && Number.isInteger(value.expiresAt)) {
      return { status: value.status, expiresAt: value.expiresAt, ...(value.pendingStart === true ? { pendingStart: true } : {}) };
    }
  } catch { /* An unreadable cache counts as no cache. */ }
  return null;
}

export function writeCachedAccess(access, storage = browserStorage()) {
  try { storage?.setItem(ACCESS_CACHE_KEY, JSON.stringify(access)); } catch { /* The server cookie still decides online. */ }
}
