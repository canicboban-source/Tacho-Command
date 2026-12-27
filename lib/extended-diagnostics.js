import { sanitizeTechnicalDetails } from "./technical-details.js";

// The version changes whenever the scope grows, so an older consent never covers new data.
export const EXTENDED_DIAGNOSTICS_KEY = "tachocommand.extended-diagnostics.v2";
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function readExtendedDiagnosticsConsent(storage = browserStorage()) {
  try { return storage?.getItem(EXTENDED_DIAGNOSTICS_KEY) === "granted"; } catch { return false; }
}

/** Returns the state that was really saved: without storage the opt-in stays off. */
export function writeExtendedDiagnosticsConsent(granted, storage = browserStorage()) {
  try {
    if (granted) storage?.setItem(EXTENDED_DIAGNOSTICS_KEY, "granted");
    else storage?.removeItem(EXTENDED_DIAGNOSTICS_KEY);
  } catch { /* Reading back below decides. */ }
  return readExtendedDiagnosticsConsent(storage);
}

const BRANDS = [[/Samsung Internet/i, "Samsung Internet"], [/Edge/i, "Edge"], [/Opera/i, "Opera"], [/Google Chrome|Chromium/i, "Chrome"]];

/** Phone and browser model. Must be called only after the driver's opt-in. */
export async function collectPhoneDetails(navigatorImpl = globalThis.navigator) {
  const data = navigatorImpl?.userAgentData;
  if (!data || typeof data.getHighEntropyValues !== "function") return null;
  try {
    const values = await data.getHighEntropyValues(["model", "platformVersion"]);
    const brands = Array.isArray(data.brands) ? data.brands : [];
    let browser = null;
    for (const [expression, name] of BRANDS) {
      const match = brands.find((item) => expression.test(item?.brand ?? ""));
      if (match) { browser = name + " " + String(match.version).split(".")[0]; break; }
    }
    return sanitizeTechnicalDetails({
      phoneModel: typeof values?.model === "string" ? values.model.trim() : null,
      androidVersion: data.platform === "Android" ? values?.platformVersion : null,
      browser,
    });
  } catch { return null; }
}

/** Battery manager of the browser, where it exists. Must be called only after the opt-in. */
export async function openBattery(navigatorImpl = globalThis.navigator) {
  try { return typeof navigatorImpl?.getBattery === "function" ? await navigatorImpl.getBattery() : null; } catch { return null; }
}

/** Current phone state, rounded so it cannot be used to recognise a phone. */
export function currentPhoneState(battery, navigatorImpl = globalThis.navigator) {
  return sanitizeTechnicalDetails({
    batteryPercent: Number.isFinite(battery?.level) ? Math.round(battery.level * 10) * 10 : null,
    charging: typeof battery?.charging === "boolean" ? battery.charging : null,
    online: navigatorImpl?.onLine,
    network: navigatorImpl?.connection?.effectiveType,
  }) ?? {};
}
