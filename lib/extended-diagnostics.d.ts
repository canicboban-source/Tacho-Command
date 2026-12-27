import type { TechnicalDetails } from "./technical-details.js";
export declare const EXTENDED_DIAGNOSTICS_KEY: string;
export declare function readExtendedDiagnosticsConsent(storage?: Pick<Storage, "getItem"> | null): boolean;
export declare function writeExtendedDiagnosticsConsent(granted: boolean, storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null): boolean;
export declare function collectPhoneDetails(navigatorImpl?: unknown): Promise<TechnicalDetails | null>;
export type PhoneBattery = Readonly<{ level?: number; charging?: boolean }>;
export declare function openBattery(navigatorImpl?: unknown): Promise<PhoneBattery | null>;
export declare function currentPhoneState(battery: PhoneBattery | null, navigatorImpl?: unknown): TechnicalDetails;
