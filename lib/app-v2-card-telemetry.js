import {
  createTechnicalTelemetryAttemptCode,
} from "./technical-telemetry.js";
import { clearReadMarker, postTechnicalTelemetry, saveReadMarker } from "./technical-telemetry-client.js";
import { classifyTachographModel, transportTechnicalDetails } from "./technical-details.js";
import { getTachoCommandBuildSha, TACHOCOMMAND_VERSIONS } from "./product-version.js";

const classifyCardError = (error) => {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/BLE_CANCELLED|AbortError/i.test(message)) return "operation_cancelled";
  if (message === "LIVE provera se nije završila na vreme.") return "live_idle_timeout";
  if (message === "LIVE_CLOSE_TIMEOUT") return "live_close_timeout";
  if (message === "LIVE_CLOSE_FAILED") return "live_close_failed";
  if (/Brzina tahografa nije potvrđena/.test(message)) return "stationary_response_unconfirmed";
  if (/Vozilo nije na 0 km\/h/.test(message)) return "stationary_response_nonzero";
  if (/Prvo povežite tahograf|LIVE veza je završena pre očitavanja|Tahograf iz LIVE veze nije dostupan/.test(message)) return "live_unavailable";
  if (/Bluetooth nije dostupan/i.test(message)) return "bluetooth_unavailable";
  if (/GATT/i.test(message)) return "gatt_connect_failed";
  if (/servis nije pronađen/i.test(message)) return "service_missing";
  if (/karakteristike nisu pronađene/i.test(message)) return "characteristic_missing";
  if (/credit timeout/i.test(message)) return "credits_timeout";
  if (/zatvorio.*flow-control|VU je zatvorio/i.test(message)) return "peer_closed";
  if (/redosled|sequence|counter/i.test(message)) return "packet_sequence_error";
  if (/TIMEOUT/i.test(message)) return "read_timeout";
  if (/NRC/i.test(message)) return "negative_response";
  if (/TLV|payload/i.test(message)) return "payload_invalid";
  if (/prekinut|disconnect|zatvoren/i.test(message)) return "disconnected";
  return "unknown";
};

// Report a bounded failure category, never parser exception text or driver data.
const classifyCardPipelineStatus = (result) => {
  const status = result?.status;
  if (status === "parser_error") {
    const code = result?.pipelineResult?.parserFailureCode;
    if (["parser_tlv_invalid", "parser_activity_missing",
      "parser_circular_invalid", "parser_activity_invalid"].includes(code)) return code;
  }
  if (status === "accepted_unsaved" || status === "storage_error") return "storage_error";
  if (status === "parser_error" || status === "rejected_parser_result") return "parser_rejected";
  if (status === "rejected_payload") return "payload_invalid";
  if (status === "rejected_incomplete" || status === "rejected_invalid" || status === "session_rejected") {
    return "card_result_rejected";
  }
  return "unknown";
};

const event = (identity, name, phase, outcome, progress, extra = {}) => ({
  sessionId: identity.sessionId,
  attemptCode: identity.attemptCode,
  event: name,
  phase,
  outcome,
  deviceFamily: "unknown",
  stage: progress.stage,
  lastConfirmedStage: progress.lastConfirmedStage,
  packetCount: progress.submessages,
  byteCount: progress.byteLength,
  ...extra,
});

/**
 * @param {{ cryptoImpl?: any, postTelemetry?: any, now?: () => number, preparing?: boolean,
 *   deviceName?: string | null, screenLock?: () => string | null, attemptInVisit?: number | null,
 *   previousAttempt?: string | null, marker?: { save: (event: any) => void, clear: () => void }, documentImpl?: any }} [options]
 */
export function createAppV2CardTelemetry({
  cryptoImpl = globalThis.crypto,
  postTelemetry = postTechnicalTelemetry,
  now = () => Date.now(),
  preparing = false,
  // Only the known model name is reported; the Bluetooth name itself stays on the phone.
  deviceName = null,
  // Reports whether the browser really kept the screen on.
  screenLock = () => null,
  attemptInVisit = null,
  previousAttempt = null,
  // Keeps the exact last packet on the phone in case the page is killed.
  marker = { save: saveReadMarker, clear: clearReadMarker },
  documentImpl = globalThis.document,
} = {}) {
  if (!cryptoImpl || typeof cryptoImpl.randomUUID !== "function") return null;
  let identity;
  try {
    identity = Object.freeze({
      sessionId: cryptoImpl.randomUUID(),
      attemptCode: createTechnicalTelemetryAttemptCode(cryptoImpl),
    });
  } catch { return null; } // Diagnostics must never prevent a card read.
  const startedAt = Number(now());
  const events = [];
  let sequence = 0;
  const elapsedMs = () => Math.max(0, Math.floor(Number(now()) - startedAt));
  const nextEvent = (...args) => ({ durationMs: elapsedMs(), ...event(identity, ...args), sequence: ++sequence });
  let transportDiagnostic = null;
  let lastPacketAt = null;
  let maxPacketGapMs = null;
  let slowGaps = 0;
  let packetGaps = 0;
  let packetGapTotal = 0;
  const recentGaps = [];
  let hiddenCount = 0;
  // A phone can kill a background page without a final event. These checkpoints are
  // queued locally first, so the next visit can still report what happened.
  const interruption = (extra = {}) => {
    if (finished) return;
    checkpoint(nextEvent(transportStarted ? "card_transfer_progress" : "card_preparation_progress",
      transportStarted ? "card_transfer" : "card_preparation", "positive", progress,
      { details: { ...details(), ...extra } }));
  };
  const onVisibility = () => {
    if (documentImpl?.visibilityState !== "hidden") return;
    hiddenCount += 1;
    if (hiddenCount <= 5) interruption();
  };
  const onPageHide = () => interruption({ pageClosed: true });
  const screenState = () => { try { return screenLock(); } catch { return null; } };
  const tachograph = classifyTachographModel(deviceName);
  const average = (values) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  const details = () => ({
    appVersion: TACHOCOMMAND_VERSIONS.app,
    buildSha: getTachoCommandBuildSha(),
    ...transportTechnicalDetails(transportDiagnostic),
    maxPacketGapMs,
    slowGaps,
    attemptInVisit,
    previousAttempt,
    hiddenCount,
    screenLock: screenState(),
    averagePacketMs: packetGaps > 0 ? Math.round(packetGapTotal / packetGaps) : null,
    recentPacketMs: average(recentGaps),
    tachograph,
  });
  let progress = Object.freeze({ submessages: 0, byteLength: 0,
    stage: preparing ? "preparation_requested" : null, lastConfirmedStage: null });
  let diagnosticErrorCode = null;
  let diagnosticNrc = null;
  let lastCheckpoint = 0;
  const checkpoint = (entry) => { try { void Promise.resolve(postTelemetry([entry])).catch(() => {}); } catch {} };
  let transportFailed = false;
  let transportStarted = !preparing;
  let finished = false;
  let finishPromise = null;

  events.push(nextEvent(preparing ? "card_preparation_start" : "card_read_start",
    preparing ? "card_preparation" : "card_transport", "start", progress, { details: details() }));
  checkpoint(events[0]);
  try {
    documentImpl?.addEventListener?.("visibilitychange", onVisibility);
    documentImpl?.defaultView?.addEventListener?.("pagehide", onPageHide);
  } catch {}

  return Object.freeze({
    attemptCode: identity.attemptCode,
    preparationStage(stage) {
      if (transportStarted || transportFailed || finished) return;
      progress = Object.freeze({ ...progress, stage,
        lastConfirmedStage: stage === "stationary_confirmed" ? stage : progress.lastConfirmedStage });
      const entry = nextEvent("card_preparation_progress", "card_preparation", "positive", progress);
      events.push(entry); checkpoint(entry);
    },
    preparationError(error, { cancelled = false } = {}) {
      if (transportFailed || finished) return;
      transportFailed = true;
      const errorCode = cancelled ? "operation_cancelled" : classifyCardError(error);
      events.push(nextEvent("card_preparation_error", "card_preparation",
        errorCode === "operation_cancelled" ? "cancelled" : "error", progress, {
          details: details(),
          errorCode,
        }));
    },
    transportStart() {
      if (transportStarted || transportFailed || finished) return;
      transportStarted = true;
      progress = Object.freeze({ ...progress, stage: "card_ready", lastConfirmedStage: "card_ready" });
      const entry = nextEvent("card_read_start", "card_transport", "start", progress);
      events.push(entry); checkpoint(entry);
    },
    progress(value = {}) {
      if (Number.isInteger(value.submessages) && value.submessages > progress.submessages) {
        const at = Number(now());
        if (lastPacketAt !== null) {
          const gap = Math.floor(at - lastPacketAt);
          maxPacketGapMs = Math.max(maxPacketGapMs ?? 0, gap);
          if (gap >= 2000) slowGaps += 1;
          packetGaps += value.submessages - progress.submessages; packetGapTotal += gap;
          recentGaps.push(gap); if (recentGaps.length > 10) recentGaps.shift();
        }
        lastPacketAt = at;
      }
      progress = Object.freeze({
        submessages: Number.isInteger(value.submessages) && value.submessages >= 0
          ? value.submessages : progress.submessages,
        byteLength: Number.isInteger(value.byteLength) && value.byteLength >= 0
          ? value.byteLength : progress.byteLength,
        stage: progress.stage,
        lastConfirmedStage: progress.lastConfirmedStage,
      });
      try { marker.save(nextEvent("card_transfer_progress", "card_transfer", "positive", progress, { details: details() })); } catch {}
      if (progress.submessages >= lastCheckpoint + 10) {
        lastCheckpoint = progress.submessages;
        checkpoint(nextEvent("card_transfer_progress", "card_transfer", "positive", progress));
      }
    },
    diagnostic(value = {}) {
      // Cleanup after a failure keeps reporting; the first error snapshot describes the failure itself.
      if (!transportDiagnostic?.errorCode) transportDiagnostic = value;
      progress = Object.freeze({
        ...progress,
        stage: value.stage ?? progress.stage,
        lastConfirmedStage: value.lastConfirmedStage ?? progress.lastConfirmedStage,
      });
      if (value.errorCode) {
        const nrc = /^NRC 0x([0-9A-F]{2})$/i.exec(value.errorCode);
        diagnosticNrc = nrc ? Number.parseInt(nrc[1], 16) : null;
        // The transport says "cancelled" only when the read was stopped in the app itself.
        diagnosticErrorCode = nrc ? "negative_response" : value.errorCode === "cancelled" ? "operation_cancelled" : value.errorCode;
      }
    },
    transportComplete() {
      events.push(nextEvent("card_transfer_complete", "card_transfer", "complete", progress, {
        details: details(),
      }));
    },
    transportError(error) {
      transportFailed = true;
      const errorCode = diagnosticErrorCode ?? classifyCardError(error);
      events.push(nextEvent("card_transfer_error", "card_transfer",
        errorCode === "operation_cancelled" ? "cancelled" : "error", progress, {
        details: details(),
        errorCode,
        nrc: diagnosticNrc,
      }));
    },
    finish(result) {
      if (finished) return finishPromise;
      finished = true;
      try {
        documentImpl?.removeEventListener?.("visibilitychange", onVisibility);
        documentImpl?.defaultView?.removeEventListener?.("pagehide", onPageHide);
      } catch {}
      if (!transportFailed) {
        const accepted = ["accepted", "accepted_unsaved"].includes(result?.status);
        events.push(nextEvent(
          accepted ? "card_pipeline_complete" : "card_pipeline_error",
          "card_pipeline",
          accepted ? "complete" : "error",
          progress,
          {
            details: details(),
            ...(accepted && result?.status === "accepted" ? {} : { errorCode: classifyCardPipelineStatus(result) }),
          },
        ));
      }
      try { marker.clear(); } catch {}
      finishPromise = Promise.resolve().then(() => postTelemetry(events))
        .catch(() => Object.freeze({ status: "network_unavailable", accepted: 0 }));
      return finishPromise;
    },
  });
}
