export declare const PAGE_OPEN_RETENTION_DAYS: number;
export type PageOpen = Readonly<{ surface: "landing" | "app"; country: string }>;
export declare function pageOpenFor(request: Request, response: Response): PageOpen | null;
export declare function countPageOpen(db: D1Database | undefined, open: PageOpen | null, nowMs?: number): Promise<void>;
export declare const PAGE_OPENS_SQL: string;
export declare function pageOpensWindow(windowDays: number, nowMs?: number): [string, number];
export type PageOpenSummary = Readonly<{
  landing: number; app: number;
  daily: readonly Readonly<{ day: string; landing: number; app: number }>[];
  countries: readonly Readonly<{ country: string | null; landing: number; app: number }>[];
}>;
export declare function summarizePageOpens(rows: readonly unknown[]): PageOpenSummary;
