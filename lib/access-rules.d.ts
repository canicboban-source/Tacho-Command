export type Access = Readonly<{
  status: "loading" | "unavailable" | "open_beta" | "not_started" | "active" | "licensed" | "expired";
  expiresAt?: number;
  pendingStart?: boolean;
}>;
export declare const TRIAL_SECONDS: number;
export declare const ACCESS_CACHE_KEY: string;
export declare function accessRules(status: string): Readonly<{ use: boolean; files: boolean }>;
export declare function accessAt(access: Access, nowMs: number): Access;
export declare function remainingLabel(expiresAt: number, nowMs: number): string;
export declare function readCachedAccess(storage?: Storage | null): Access | null;
export declare function writeCachedAccess(access: Access, storage?: Storage | null): void;
