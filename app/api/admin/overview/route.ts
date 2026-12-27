import { summarizeTechnicalAttempts } from "../../../../lib/admin-card-attempts.js";
import { PAGE_OPEN_RETENTION_DAYS, PAGE_OPENS_SQL, pageOpensWindow, summarizePageOpens } from "../../../../lib/page-opens.js";
import { parseTechnicalDetails } from "../../../../lib/technical-details.js";
import {
  ADMIN_SESSION_COOKIE,
  readCookieValue,
  verifyAdminSessionToken,
} from "../../../../lib/admin-auth.js";
import { isAdminRequestHost } from "../../../../lib/admin-host.js";

type CountRow = Readonly<{ key?: string; count?: number | string | null }>;
type TechnicalRow = Readonly<{
  event_sequence?: number | null;
  attempt_code?: string | null;
  event?: string | null;
  phase?: string | null;
  outcome?: string | null;
  error_code?: string | null;
  stage?: string | null;
  last_confirmed_stage?: string | null;
  nrc?: number | string | null;
  packet_count?: number | string | null;
  byte_count?: number | string | null;
  duration_ms?: number | string | null;
  created_at?: number | string | null;
  details?: string | null;
}>;

const WINDOWS = [1, 7, 30, 60];
const MAX_ATTEMPTS = 500;

const json = (body: unknown, init: ResponseInit = {}) =>
  Response.json(body, {
    ...init,
    headers: {
      "cache-control": "no-store",
      ...init.headers,
    },
  });

const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const rowsToCounts = (rows: readonly CountRow[]) =>
  Object.fromEntries(
    rows
      .filter((row) => typeof row.key === "string")
      .map((row) => [row.key as string, numeric(row.count)]),
  );

async function authorized(request: Request) {
  const signingSecret = process.env.ADMIN_SIGNING_SECRET?.trim();
  if (!signingSecret) return false;
  return Boolean(await verifyAdminSessionToken(
    signingSecret,
    readCookieValue(request, ADMIN_SESSION_COOKIE),
  ));
}

export async function GET(request: Request) {
  if (!isAdminRequestHost(request)) return json({ status: "not_found" }, { status: 404 });
  if (!(await authorized(request))) {
    const configured = Boolean(process.env.ADMIN_SIGNING_SECRET?.trim());
    return json({ status: configured ? "unauthorized" : "unavailable" }, { status: configured ? 401 : 503 });
  }

  try {
    const { env } = await import("cloudflare:workers");
    if (!env.DB) return json({ status: "storage_unavailable" }, { status: 503 });

    const now = Math.floor(Date.now() / 1000);
    const requested = Number(new URL(request.url).searchParams.get("days"));
    const windowDays = WINDOWS.includes(requested) ? requested : 30;
    const since = now - windowDays * 24 * 60 * 60;

    const [
      pageOpenRows,
      technicalSummary,
      outcomeCounts,
      recentTechnicalRows,
    ] = await Promise.all([
      env.DB.prepare(PAGE_OPENS_SQL).bind(...pageOpensWindow(windowDays, now * 1000)).all(),
      env.DB.prepare(
        "SELECT COUNT(*) AS total_events, COUNT(DISTINCT COALESCE(attempt_code, session_id)) AS attempts, MAX(created_at) AS last_event_at FROM technical_telemetry_events WHERE created_at >= ?1",
      ).bind(since).first(),
      env.DB.prepare(
        "SELECT outcome AS key, COUNT(*) AS count FROM technical_telemetry_events WHERE created_at >= ?1 GROUP BY outcome ORDER BY count DESC",
      ).bind(since).all(),
      env.DB.prepare(
        // The limit counts attempts, not events: one long card read stores dozens of progress
        // events, which previously pushed older readings out of the list.
        `WITH latest AS (
          SELECT attempt_code AS code, MAX(created_at) AS last_at FROM technical_telemetry_events
          WHERE attempt_code IS NOT NULL AND created_at >= ?1
          GROUP BY attempt_code ORDER BY last_at DESC LIMIT ?2
        ), ranked AS (
          SELECT event_sequence, attempt_code, event, phase, outcome, error_code, packet_count, byte_count, duration_ms, created_at, stage, last_confirmed_stage, nrc, details, id,
            ROW_NUMBER() OVER (PARTITION BY attempt_code, event ORDER BY packet_count DESC, id DESC) AS place
          FROM technical_telemetry_events
          WHERE created_at >= ?1 AND attempt_code IN (SELECT code FROM latest)
        )
        SELECT event_sequence, attempt_code, event, phase, outcome, error_code, packet_count, byte_count, duration_ms, created_at, stage, last_confirmed_stage, nrc, details
        FROM ranked WHERE event <> 'card_transfer_progress' OR details IS NOT NULL OR place = 1
        ORDER BY created_at DESC, id DESC`,
      ).bind(since, MAX_ATTEMPTS).all(),
    ]);

    const technicalOutcomes = rowsToCounts((outcomeCounts.results ?? []) as CountRow[]);
    const recentTechnical = ((recentTechnicalRows.results ?? []) as TechnicalRow[]).map((row) => ({
      attemptCode: typeof row.attempt_code === "string" ? row.attempt_code : "",
      event: typeof row.event === "string" ? row.event : "unknown",
      phase: typeof row.phase === "string" ? row.phase : "unknown",
      outcome: typeof row.outcome === "string" ? row.outcome : "unknown",
      errorCode: typeof row.error_code === "string" ? row.error_code : null,
      stage: typeof row.stage === "string" ? row.stage : null,
      lastConfirmedStage: typeof row.last_confirmed_stage === "string" ? row.last_confirmed_stage : null,
      nrc: row.nrc == null ? null : numeric(row.nrc),
      packetCount: numeric(row.packet_count),
      byteCount: numeric(row.byte_count),
      durationMs: row.duration_ms == null ? null : numeric(row.duration_ms),
      details: parseTechnicalDetails(row.details),
      sequence: row.event_sequence ?? null,
      createdAt: numeric(row.created_at),
    })).filter((row) => row.attemptCode && row.createdAt);

    return json({
      status: "ready",
      generatedAt: now,
      windowDays,
      opens: summarizePageOpens(pageOpenRows.results ?? []),
      technical: {
        attempts: numeric(technicalSummary?.attempts),
        totalEvents: numeric(technicalSummary?.total_events),
        lastEventAt: numeric(technicalSummary?.last_event_at) || null,
        outcomes: technicalOutcomes,
        attemptLimit: MAX_ATTEMPTS,
        attemptDetails: summarizeTechnicalAttempts(recentTechnical, now).sort((a, b) => b.lastAt - a.lastAt),
      },
      privacy: {
        aggregateOnly: false,
        openRetentionDays: PAGE_OPEN_RETENTION_DAYS,
        technicalRetentionDays: 60,
        technicalAttemptDetails: true,
      },
    });
  } catch {
    return json({ status: "storage_unavailable" }, { status: 503 });
  }
}
