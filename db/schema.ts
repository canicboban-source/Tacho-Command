import { index, primaryKey, uniqueIndex, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const technicalTelemetryEvents = sqliteTable(
  "technical_telemetry_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sequence: integer("event_sequence"),
    sessionId: text("session_id").notNull(),
    attemptCode: text("attempt_code"),
    event: text("event").notNull(),
    phase: text("phase").notNull(),
    outcome: text("outcome").notNull(),
    did: text("did"),
    durationMs: integer("duration_ms"),
    nrc: integer("nrc"),
    deviceFamily: text("device_family").notNull(),
    errorCode: text("error_code"),
    stage: text("stage"),
    lastConfirmedStage: text("last_confirmed_stage"),
    packetCount: integer("packet_count"),
    byteCount: integer("byte_count"),
    details: text("details"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("technical_session_sequence").on(table.sessionId, table.sequence),
    index("technical_telemetry_created_at_idx").on(table.createdAt),
    index("technical_telemetry_session_idx").on(table.sessionId),
    index("technical_telemetry_attempt_code_idx").on(table.attemptCode),
  ],
);


// No longer written. Kept until the last visits stored by older versions expire.
export const productAnalyticsEvents = sqliteTable(
  "product_analytics_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visitId: text("visit_id").notNull(),
    event: text("event").notNull(),
    surface: text("surface").notNull(),
    locale: text("locale").notNull(),
    source: text("source").notNull(),
    country: text("country"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("product_analytics_created_at_idx").on(table.createdAt),
    index("product_analytics_visit_idx").on(table.visitId),
    index("product_analytics_event_idx").on(table.event),
    index("product_analytics_surface_idx").on(table.surface),
  ],
);

export const pageOpenCounts = sqliteTable("page_open_counts", {
  day: text("day").notNull(),
  country: text("country").notNull(),
  surface: text("surface").notNull(),
  opens: integer("opens").notNull(),
}, (table) => [primaryKey({ columns: [table.day, table.country, table.surface] })]);

// Email addresses are delivered to the mail provider, not stored in these tables.
export const betaAccounts = sqliteTable('beta_accounts', {
  id: text('id').primaryKey().notNull(),
  createdAt: integer('created_at').notNull(),
  trialStartedAt: integer('trial_started_at'),
});
export const betaLoginTokens = sqliteTable('beta_login_tokens', {
  tokenHash: text('token_hash').primaryKey().notNull(),
  accountId: text('account_id').notNull().references(()=>betaAccounts.id),
  expiresAt: integer('expires_at').notNull(),
},table=>[index('beta_login_expiry_idx').on(table.expiresAt)]);
export const betaSessions = sqliteTable('beta_sessions', {
  tokenHash: text('token_hash').primaryKey().notNull(),
  accountId: text('account_id').notNull().references(()=>betaAccounts.id),
  expiresAt: integer('expires_at').notNull(),
},table=>[index('beta_session_expiry_idx').on(table.expiresAt)]);
export const betaRequestLimits = sqliteTable('beta_request_limits', {
  id: text('id').primaryKey().notNull(), count:integer('count').notNull(), expiresAt:integer('expires_at').notNull(),
});
