export type CardRecordSection = "vehicles" | "places" | "conditions" | "events" | "faults" | "controls" | "positions" | "borders" | "loads";
type Plate = { country: string | null; plate: string | null };
export type CardPosition = Readonly<{ measuredAt: string | null; lat: number; lon: number }>;
export type CardVehicle = Readonly<Plate & { from: string; to: string | null; kmFrom: number | null; kmTo: number | null }>;
export type CardPlace = Readonly<{ at: string; kind: "begin" | "end"; country: string | null; km: number | null; position: CardPosition | null }>;
export type CardCondition = Readonly<{ at: string; kind: "out-begin" | "out-end" | "ferry-begin" | "ferry-end" }>;
export type CardEvent = Readonly<Plate & { from: string; to: string | null; code: number }>;
export type CardControl = Readonly<Plate & { at: string; checks: readonly ("card" | "vu" | "print" | "display" | "calibration")[] }>;
export type CardDrivingPosition = Readonly<{ at: string; position: CardPosition | null; km: number | null }>;
export type CardBorder = Readonly<{ at: string; left: string | null; entered: string | null; position: CardPosition | null; km: number | null }>;
export type CardLoad = Readonly<{ at: string; kind: "load" | "unload" | "both"; position: CardPosition | null; km: number | null }>;
export type CardRecords = Readonly<{
  vehicles: readonly CardVehicle[]; places: readonly CardPlace[]; conditions: readonly CardCondition[];
  events: readonly CardEvent[]; faults: readonly CardEvent[]; controls: readonly CardControl[];
  positions: readonly CardDrivingPosition[]; borders: readonly CardBorder[]; loads: readonly CardLoad[];
  /** Sections where a list or a record could not be read. */
  unreadable: readonly CardRecordSection[];
  /** Sections this card generation does not contain. */
  absent: readonly CardRecordSection[];
}>;
export declare const CARD_RECORD_SECTIONS: readonly CardRecordSection[];
export declare function decodeCardText(bytes: Uint8Array): string | null;
export declare function parseCardRecords(objects: readonly Readonly<{ tag: string; value: Uint8Array }>[]): CardRecords;
export declare function normalizeCardRecords(input: unknown): CardRecords | null;
