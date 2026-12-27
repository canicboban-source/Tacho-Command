import type { AdminAttempt } from "./admin-card-attempts.js";
export declare function stageLabel(stage: string | null | undefined): string;
export declare function explainAttempt(attempt: AdminAttempt): string[];
export type Tally = Readonly<{ key: string; total: number; complete: number; failed: number }>;
export declare function summarizeCardHealth(attempts: readonly AdminAttempt[]): Readonly<{
  total: number; complete: number; failed: number; open: number; cancelled: number; running: number;
  successRate: number | null; medianDurationMs: number | null; medianPackets: number | null;
  live: Readonly<{ total: number; ok: number; successRate: number | null }>;
  reasons: readonly Readonly<{ code: string; label: string; count: number; lastAt: number; medianPackets: number | null }>[];
  buckets: readonly Readonly<{ label: string; count: number }>[];
  backgrounded: number; withDetails: number;
  versions: readonly Tally[]; phones: readonly Tally[]; androids: readonly Tally[]; browsers: readonly Tally[]; tachographs: readonly Tally[];
}>;
export declare function dailyCardResults(attempts: readonly AdminAttempt[], days: number, nowSeconds: number): readonly Readonly<{ day: string; complete: number; stopped: number; other: number }>[];
export declare function describeCountries(rows: readonly Readonly<{ country: string | null; sessions: number; appSessions: number }>[]): Readonly<{
  total: number; unknown: number; eu: number; outsideEu: number;
  rows: readonly Readonly<{ country: string | null; name: string; eu: boolean; sessions: number; appSessions: number }>[];
}>;
