// One question before the first read. Without "granted" no report is stored or sent.
export const DIAGNOSTICS_CONSENT_KEY = "tachocommand.read-diagnostics.v1";
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** "granted", "declined", or null while the driver has not answered. */
export function readDiagnosticsConsent(storage = browserStorage()) {
  try {
    const value = storage?.getItem(DIAGNOSTICS_CONSENT_KEY);
    return value === "granted" || value === "declined" ? value : null;
  } catch { return null; }
}

/** Returns the state that was really saved: without storage nothing is ever sent. */
export function writeDiagnosticsConsent(granted, storage = browserStorage()) {
  try { storage?.setItem(DIAGNOSTICS_CONSENT_KEY, granted ? "granted" : "declined"); } catch { /* Reading back decides. */ }
  return readDiagnosticsConsent(storage);
}
