import { parseAppV2CardPayload } from "./app-v2-canonical-card-parser.js";
import { processAppV2ParsedCard } from "./app-v2-card-pipeline.js";

// Classify only known parser invariants; no exception text or card bytes leave the device.
function parserFailureCode(error) {
  const message = error instanceof Error ? error.message : "";
  if (/^(Truncated DDD TLV|Reserved DDD TLV)/.test(message)) return "parser_tlv_invalid";
  if (message === "Driver_Activity_Data TLV not found") return "parser_activity_missing";
  if (/^(Circular |Activity pointer|Oldest record|Broken previous-record-length chain|Invalid daily activity record length)/.test(message)) {
    return "parser_circular_invalid";
  }
  if (/^(Daily activity record |Activity minute outside|Duplicate or non-monotonic activity minute|Invalid activity |Driver activity block too short)/.test(message)) {
    return "parser_activity_invalid";
  }
  return "parser_rejected";
}

function byteArray(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return null;
}

export async function handoffCompletedCardPayload({
  payload,
  parseCard,
  storage,
  capturedAtIso = new Date().toISOString(),
} = {}) {
  const bytes = byteArray(payload);
  if (!bytes || bytes.byteLength === 0 || typeof parseCard !== "function") {
    return Object.freeze({
      status: "rejected_payload",
      card: null,
      snapshot: null,
    });
  }

  let parserResult;
  try {
    parserResult = await parseCard(bytes);
  } catch (error) {
    return Object.freeze({
      status: "parser_error",
      parserFailureCode: parserFailureCode(error),
      card: null,
      snapshot: null,
    });
  }

  return processAppV2ParsedCard({
    storage,
    parserResult,
    capturedAtIso,
  });
}


export function handoffCanonicalAppV2CardPayload({
  payload,
  storage,
  capturedAtIso = new Date().toISOString(),
} = {}) {
  return handoffCompletedCardPayload({
    payload,
    parseCard: parseAppV2CardPayload,
    storage,
    capturedAtIso,
  });
}
