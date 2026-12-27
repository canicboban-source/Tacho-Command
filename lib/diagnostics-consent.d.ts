export type DiagnosticsConsent = "granted" | "declined" | null;
export declare const DIAGNOSTICS_CONSENT_KEY: string;
export declare function readDiagnosticsConsent(storage?: Storage | null): DiagnosticsConsent;
export declare function writeDiagnosticsConsent(granted: boolean, storage?: Storage | null): DiagnosticsConsent;
