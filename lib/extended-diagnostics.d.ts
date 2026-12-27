import type { TechnicalDetails } from "./technical-details.js";
export declare const EXTENDED_DIAGNOSTICS_KEY: string;
export declare function readExtendedDiagnosticsConsent(storage?: Pick<Storage, "getItem"> | null): boolean;
export declare function writeExtendedDiagnosticsConsent(granted: boolean, storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null): boolean;
export declare function collectPhoneDetails(navigatorImpl?: unknown): Promise<TechnicalDetails | null>;
