import { sanitizeTechnicalDetails } from "./technical-details.js";

export const EXTENDED_DIAGNOSTICS_KEY = "tachocommand.extended-diagnostics.v1";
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
