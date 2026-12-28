import type { TechnicalTelemetryEvent } from "./technical-telemetry.js";

export type TechnicalTelemetryPostResult = Readonly<{
  status: "accepted" | "storage_unavailable" | "network_unavailable" | "no_valid_events" | "not_consented" | "rejected";
  accepted: number;
}>;

export function postTechnicalTelemetry(
  events: readonly Partial<TechnicalTelemetryEvent>[],
  options?: {
    endpoint?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    storage?: Storage | null;
    consent?: "granted" | "declined" | null;
  },
): Promise<TechnicalTelemetryPostResult>;

export function flushQueuedTechnicalTelemetry(options?: { storage?: Storage | null; fetchImpl?: typeof fetch }): Promise<number>;
export function dropReportsWithoutConsent(storage?: Storage | null): void;
export function saveReadMarker(event: unknown, storage?: Storage | null): void;
export function clearReadMarker(storage?: Storage | null): void;
export function recoverReadMarker(storage?: Storage | null): boolean;
