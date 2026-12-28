import type { CardRecords } from "./card-records.js";

export type AppV2CanonicalCardSegment = Readonly<{
  activity: "rest" | "availability" | "work" | "driving";
  startMinute: number;
  endMinute: number;
  cardStatus: "inserted" | "not-inserted";
  crewPassenger?: true;
}>;

export type AppV2CanonicalCardDay = Readonly<{
  date: string;
  segments: readonly AppV2CanonicalCardSegment[];
}>;

export type AppV2CanonicalCardParseResult = Readonly<{
  complete: true;
  generation: "gen1" | "gen2";
  sourceTag: "050400" | "050402";
  driverName: string | null;
  cardLast4: string | null;
  days: readonly AppV2CanonicalCardDay[];
  /** Dates found on the card whose activity could not be read in either list. */
  unreadableDates: readonly string[];
  /** Part of a list was damaged so its dates are not known. */
  recordsLost: boolean;
  /** Vehicles, places and the other lists on the card. */
  records: CardRecords;
}>;

export declare function parseAppV2CardPayload(
  input: ArrayBuffer | ArrayBufferView,
): AppV2CanonicalCardParseResult;
