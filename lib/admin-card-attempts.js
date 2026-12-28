import { diagnosticForAttempt } from "./diagnostic-codes.js";
// These versions stored a cancelled transfer as an unknown error. In them no other cause left
// an unknown code on this event, so the stored report can be read as what it was.
const CANCEL_STORED_AS_UNKNOWN = new Set([
  "2026.12.27-beta.1", "2026.12.27-beta.2", "2026.12.27-beta.4", "2026.12.27-beta.5", "2026.12.28-beta.3",
]);
const cancelledTransfer = (row) => row.outcome === "cancelled"
  || (row.errorCode === "unknown" && CANCEL_STORED_AS_UNKNOWN.has(row.details?.appVersion));

// Rows arrive newest first. Only allow-listed technical fields reach the admin UI.
export function summarizeTechnicalAttempts(rows, nowSeconds = Math.floor(Date.now() / 1000)) {
  const attempts = new Map();
  const groups = Map.groupBy(rows, row => row.attemptCode);
  for (const group of groups.values()) {
    if (group.every(row => Number.isInteger(row.sequence))) group.sort((a, b) => b.sequence - a.sequence);
  }
  for (const row of Array.from(groups.values()).flat()) {
    if (!/^TC-[A-HJKMNP-Z2-9]{6}$/.test(row.attemptCode ?? "")) continue;
    let item = attempts.get(row.attemptCode);
    if (!item) {
      item = {
        attemptCode: row.attemptCode,
        startedAt: row.createdAt,
        lastAt: row.createdAt,
        packetCount: 0,
        byteCount: 0,
        stage: null,
        lastConfirmedStage: null,
        errorCode: null,
        nrc: null,
        status: "no_terminal_event",
        kind: row.event?.startsWith("card_") ? "card" : "live",
        phase: row.phase ?? null,
        durationMs: null,
        details: null,
        events: [],
      };
      attempts.set(row.attemptCode, item);
    }
    item.lastAt = Math.max(item.lastAt, row.createdAt);
    item.startedAt = Math.min(item.startedAt, row.createdAt);
    item.packetCount = Math.max(item.packetCount, row.packetCount ?? 0);
    item.byteCount = Math.max(item.byteCount, row.byteCount ?? 0);
    if (row.event?.startsWith("card_")) item.kind = "card";
    if (!item.phase && row.phase) item.phase = row.phase;
    if (!item.stage && row.stage) item.stage = row.stage;
    if (!item.lastConfirmedStage && row.lastConfirmedStage) item.lastConfirmedStage = row.lastConfirmedStage;
    if ((!item.errorCode || item.errorCode === "unknown") && row.errorCode) item.errorCode = row.errorCode;
    if (item.nrc == null && row.nrc != null) item.nrc = row.nrc;
    if (Number.isFinite(row.durationMs)) item.durationMs = Math.max(item.durationMs ?? 0, row.durationMs);
    // Newest first: a later report completes, but never replaces, what was already recorded.
    if (row.details) {
      item.details = { ...row.details, ...item.details };
      if (row.details.hiddenCount > item.details.hiddenCount) item.details.hiddenCount = row.details.hiddenCount;
    }
    if (item.events.length < 40) item.events.push({
      event: row.event, at: row.createdAt,
      packetCount: row.packetCount ?? 0,
      stage: row.stage ?? null,
      errorCode: row.errorCode ?? null,
      elapsedMs: Number.isFinite(row.durationMs) ? row.durationMs : null,
    });
    if (item.status === "no_terminal_event") {
      if (row.event === "card_pipeline_complete" || row.event === "snapshot_complete") item.status = "complete";
      else if (row.event === "snapshot_partial") item.status = "partial";
      else if (row.event === "card_preparation_error") item.status = row.outcome === "cancelled" ? "cancelled" : "failed";
      else if (row.event === "card_transfer_error") item.status = cancelledTransfer(row) ? "cancelled" : "failed";
      else if (row.event === "card_pipeline_error" || row.event === "error" || row.event === "disconnected") item.status = "failed";
      else if (row.event === "card_transfer_complete") item.status = "transfer_complete";
    }
  }
  return Array.from(attempts.values()).map((item) => ({
    ...item,
    // A page that closed before a later successful finish is not the reason of anything.
    details: item.details && item.status !== "no_terminal_event" ? { ...item.details, pageClosed: undefined } : item.details,
    status: item.status === "no_terminal_event" && nowSeconds - item.lastAt < 120
      ? "in_progress" : item.status,
  })).map((item) => ({...item, diagnostic: diagnosticForAttempt(item)}));
}
