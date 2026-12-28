import { parseAppV2CardPayload } from "./app-v2-canonical-card-parser.js";
import { normalizeParserCardResult } from "./app-v2-parser-card-adapter.js";
import { validateAppV2GoldenCardTlv } from "./app-v2-golden-card-protocol-core.js";
import { cardStateFromLastGoodCardSnapshot, createLastGoodCardSnapshot } from "./last-good-card-snapshot.js";

export const MAX_CARD_FILE_BYTES = 1024 * 1024;

// The file does not say when it was read. The start of its last activity is the latest
// moment it proves, so nothing after it is shown: not even as rest.
function lastEvidence(days) {
  const day = days.at(-1);
  const minute = day?.segments.at(-1)?.startMinute;
  return Number.isInteger(minute) ? new Date(Date.parse(day.date + "T00:00:00Z") + minute * 60000).toISOString() : null;
}

function driverCard(bytes) {
  // Application_Identification starts with the card type; 1 is a driver card.
  for (let offset = 0; offset < bytes.length; offset += 5 + ((bytes[offset + 3] << 8) | bytes[offset + 4])) {
    if (bytes[offset] === 0x05 && bytes[offset + 1] === 0x01 && bytes[offset + 2] % 2 === 0 && bytes[offset + 5] !== 1) return false;
  }
  return true;
}

// Reads a saved DDD for display only. Never stores or sends it, and returns null for anything
// that is not a complete driver card file.
export function readCardFile(input) {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (!bytes.length || bytes.length > MAX_CARD_FILE_BYTES) return null;
    if (!validateAppV2GoldenCardTlv(bytes).valid || !driverCard(bytes)) return null;
    const parsed = parseAppV2CardPayload(bytes);
    const capturedAtIso = lastEvidence(parsed.days);
    if (!capturedAtIso) return null;
    const card = cardStateFromLastGoodCardSnapshot(
      createLastGoodCardSnapshot(normalizeParserCardResult(parsed, { capturedAtIso }), capturedAtIso));
    return card ? Object.freeze({ card, capturedAtIso }) : null;
  } catch {
    return null;
  }
}
