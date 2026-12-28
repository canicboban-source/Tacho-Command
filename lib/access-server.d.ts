import type { Access } from "./access-rules.js";
export type AccessState = Readonly<{ trialStartedAt: number | null; paidUntil: number | null }>;
export declare const ACCESS_COOKIE: string;
export declare function createAccessToken(secret: string, state: AccessState): Promise<string>;
export declare function readAccessState(secret: string, cookieHeader: string | null): Promise<AccessState>;
export declare function describeAccess(state: AccessState, now: number): Access;
export declare function applyAccessAction(state: AccessState, action: unknown, now: number): AccessState | null;
export declare function accessCookie(token: string): string;
export declare function handleAccessRequest(request: Request, options: {
  mode: string; secret: string | undefined; now: number; readAction: () => Promise<unknown>;
}): Promise<Response>;
