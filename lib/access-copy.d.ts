export type AccessCopy = Readonly<Record<"trial" | "trialBody" | "active" | "activeBody" | "licensed" | "expired" | "expiredBody" | "offer" | "renew" | "see" | "files" | "loading" | "unavailable" | "retry" | "test" | "buy" | "expire" | "reset", string> & { points: readonly string[] }>;
export declare const accessCopy: Readonly<Record<"sr" | "en" | "de" | "ru" | "bg" | "ro" | "hu", AccessCopy>>;
