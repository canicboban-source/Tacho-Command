import type { TechnicalDetails } from "./technical-details.js";
export type AdminAttempt = Readonly<{
  attemptCode: string; startedAt: number; lastAt: number;
  packetCount: number; byteCount: number; stage: string | null; lastConfirmedStage: string | null;
  errorCode: string | null; nrc: number | null; status: string; kind: "card" | "live"; phase: string | null;
  durationMs: number | null; details: TechnicalDetails | null;
  diagnostic: Readonly<{ code: string; label: string }>;
  events: readonly Readonly<{ event: string; at: number; packetCount: number; stage: string | null; errorCode: string | null; elapsedMs: number | null }>[];
}>;
export type AdminEventRow = Readonly<{
  attemptCode: string; event: string; phase?: string; outcome?: string; errorCode?: string | null; stage?: string | null;
  lastConfirmedStage?: string | null; nrc?: number | null; packetCount?: number; byteCount?: number;
  durationMs?: number | null; details?: TechnicalDetails | null; sequence?: number | null; createdAt: number;
}>;
export declare function summarizeTechnicalAttempts(rows: readonly AdminEventRow[], nowSeconds?: number): AdminAttempt[];
