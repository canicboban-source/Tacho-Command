export type TechnicalDetails = Readonly<Partial<{
  appVersion: string; buildSha: string;
  connectMs: number; firstPacketMs: number; transferMs: number; maxPacketGapMs: number;
  packetIdleMs: number; notificationIdleMs: number; notifications: number; ignoredMessages: number;
  pendingResponses: number; serverCredits: number; queuedWrites: number; activeWrite: "credit" | "command";
  ackRequested: number; ackWritten: number; connected: boolean; hiddenCount: number; pageClosed: boolean; screenLock: "held" | "released" | "refused" | "unsupported";
  endedBy: "tachograph" | "link"; lastResponseSid: number; lastResponseNrc: number; creditWaits: number;
  slowGaps: number; attemptInVisit: number; previousAttempt: string;
  batteryPercent: number; charging: boolean; online: boolean; network: string;
  phoneModel: string; androidVersion: string; browser: string; tachograph: string;
  daysRead: number; unreadableDays: number;
}>>;
export declare const TACHOGRAPH_MODELS: readonly string[];
export declare function sanitizeTechnicalDetails(input: unknown): TechnicalDetails | null;
export declare function withoutConsentedDetails(input: unknown): TechnicalDetails | null;
export declare function parseTechnicalDetails(value: unknown): TechnicalDetails | null;
export declare function classifyTachographModel(deviceName: unknown): string | null;
export declare function transportTechnicalDetails(diagnostic: unknown): Record<string, unknown>;
