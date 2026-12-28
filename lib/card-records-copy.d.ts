import type { AppLocale } from "./product-app-copy.js";
import type { CardCondition, CardControl, CardLoad, CardPlace, CardRecordSection } from "./card-records.js";
export type CardRecordsCopy = Readonly<Record<
  CardRecordSection | CardPlace["kind"] | CardCondition["kind"] | CardLoad["kind"] | CardControl["checks"][number]
  | "title" | "control" | "none" | "absent" | "unreadable" | "older" | "note" | "noPosition"
  | "event" | "security" | "recorderFault" | "cardFault" | "code", string>
  & { commonEvents: readonly string[] }>;
export declare const cardRecordsCopy: Readonly<Record<AppLocale, CardRecordsCopy>>;
export declare function cardEventLabel(copy: CardRecordsCopy, code: number): string;
