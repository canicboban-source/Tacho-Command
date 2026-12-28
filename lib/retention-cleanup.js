import { PAGE_OPEN_RETENTION_DAYS } from "./page-opens.js";
import { TECHNICAL_TELEMETRY_RETENTION_DAYS } from "./technical-telemetry.js";

const DAY_SECONDS = 24 * 60 * 60;

/** A daily trigger runs before the published maximum retention periods. */
export async function purgeExpiredTechnicalEvents(db, nowMs = Date.now()) {
  const nowSeconds = Math.floor(nowMs / 1000);
  if (!Number.isFinite(nowSeconds) || !db?.batch || !db?.prepare) {
    throw new Error("Retention cleanup needs the production D1 binding and a valid clock");
  }
  // Allow a day for a delayed run without crossing the stated 60/90-day maximum.
  const technicalCutoff = nowSeconds - (TECHNICAL_TELEMETRY_RETENTION_DAYS - 2) * DAY_SECONDS;
  const openCutoff = nowSeconds - (PAGE_OPEN_RETENTION_DAYS - 2) * DAY_SECONDS;
  return db.batch([
    db.prepare("DELETE FROM technical_telemetry_events WHERE created_at < ?").bind(technicalCutoff),
    db.prepare("DELETE FROM product_analytics_events WHERE created_at < ?").bind(openCutoff),
    db.prepare("DELETE FROM page_open_counts WHERE day < ?").bind(new Date(openCutoff * 1000).toISOString().slice(0, 10)),
  ]);
}
