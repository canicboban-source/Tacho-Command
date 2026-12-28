import type { AppLocale } from "./product-app-copy.js";
export declare const cardOriginalDddCopy: Readonly<Record<AppLocale, Readonly<{ save: string; ready: string; missing: string;
  open: string; openNote: string; opened: string; close: string; invalid: string; cutoff: string }>>>;
export declare function originalDddFileName(readAtIso?: string | null): string;
export declare function saveOriginalDdd(payload: Uint8Array | null | undefined, readAtIso?: string | null): boolean;
