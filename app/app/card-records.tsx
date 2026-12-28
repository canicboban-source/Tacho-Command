"use client";
import { CARD_RECORD_SECTIONS, type CardPosition, type CardRecords as Records, type CardRecordSection } from "../../lib/card-records.js";
import { cardEventLabel, cardRecordsCopy, type CardRecordsCopy } from "../../lib/card-records-copy.js";
import { cardLocalDateIso, formatCardLocalTime } from "../../lib/card-local-time.js";
import type { AppLocale } from "../../lib/product-app-copy.js";
import styles from "./field-proven-premium-ui.module.css";

type Row = { from: string; to?: string | null; title: string; detail: string[] };

const km = (value: number | null) => value === null ? null : `${value} km`;
const plate = (record: { country: string | null; plate: string | null }) =>
  [record.country, record.plate].filter(Boolean).join(" · ") || "—";
// Coordinates stay plain text: a map link would send the driver's places to another company.
const place = (position: CardPosition | null, t: CardRecordsCopy) =>
  position ? `GPS ${position.lat.toFixed(4)}, ${position.lon.toFixed(4)}` : t.noPosition;
const details = (...parts: (string | null)[]) => parts.filter((part): part is string => Boolean(part));

function rowsOf(section: CardRecordSection, records: Records, t: CardRecordsCopy): Row[] {
  switch (section) {
    case "vehicles": return records.vehicles.map((r) => ({ from: r.from, to: r.to, title: plate(r),
      detail: details(r.kmFrom === null && r.kmTo === null ? null : `${r.kmFrom ?? "—"} – ${r.kmTo ?? "—"} km`) }));
    case "places": return records.places.map((r) => ({ from: r.at, title: t[r.kind],
      detail: details(r.country, km(r.km), r.position && place(r.position, t)) }));
    case "conditions": return records.conditions.map((r) => ({ from: r.at, title: t[r.kind], detail: [] }));
    case "events": case "faults": return records[section].map((r) => ({ from: r.from, to: r.to,
      title: cardEventLabel(t, r.code), detail: [plate(r)] }));
    case "controls": return records.controls.map((r) => ({ from: r.at, title: t.control,
      detail: details(r.checks.map((check) => t[check]).join(", "), plate(r)) }));
    case "positions": return records.positions.map((r) => ({ from: r.at, title: place(r.position, t), detail: details(km(r.km)) }));
    case "borders": return records.borders.map((r) => ({ from: r.at, title: `${r.left ?? "—"} → ${r.entered ?? "—"}`,
      detail: details(place(r.position, t), km(r.km)) }));
    case "loads": return records.loads.map((r) => ({ from: r.at, title: t[r.kind], detail: details(place(r.position, t), km(r.km)) }));
  }
}

// With dateIso: that day's records in time order. Without it: every list on the card, newest first.
export default function CardRecords({ records, zone, locale, dateIso }: {
  records: Records | null; zone: string; locale: AppLocale; dateIso?: string | null;
}) {
  const t = cardRecordsCopy[locale];
  if (!records) return <p>{t.older}</p>;
  const day = (instant: string) => cardLocalDateIso(Date.parse(instant), zone) ?? "";
  const clock = (instant: string) => formatCardLocalTime(Date.parse(instant), zone) ?? "—";
  const label = ({ from, to }: Row) => {
    const start = dateIso && day(from) === dateIso ? clock(from) : `${day(from)} ${clock(from)}`;
    if (!to || to === from) return start;
    return `${start} – ${day(to) === day(from) || day(to) === dateIso ? clock(to) : `${day(to)} ${clock(to)}`}`;
  };
  const list = (rows: Row[]) => rows.map((row, index) => (
    <div className={styles.daySequenceRow} key={index}>
      <time>{label(row)}</time>
      <span><b>{row.title}</b>{row.detail.map((part) => <small key={part}>{part}</small>)}</span>
    </div>
  ));

  if (dateIso) {
    const sections = CARD_RECORD_SECTIONS.map((section) => ({ section, rows: rowsOf(section, records, t)
      .filter((row) => day(row.from) <= dateIso && day(row.to ?? row.from) >= dateIso).reverse() }));
    return <>{sections.filter(({ rows }) => rows.length > 0).map(({ section, rows }) => (
      <section className={styles.daySequencePanel} key={section}><h3>{t[section]}</h3>{list(rows)}</section>
    ))}{sections.some(({ rows }) => rows.length > 0) && <p>{t.note}</p>}
    {records.unreadable.length > 0 && <p>{records.unreadable.map((section) => t[section]).join(", ")}: {t.unreadable}</p>}</>;
  }
  return <>
    <h2>{t.title}</h2>
    {CARD_RECORD_SECTIONS.map((section) => {
      const rows = rowsOf(section, records, t);
      return (
        <details className={styles.daySequencePanel} key={section}>
          <summary>{t[section]}: {records.absent.includes(section) ? "—" : rows.length}</summary>
          {records.unreadable.includes(section) && <p>{t.unreadable}</p>}
          {rows.length ? list(rows) : !records.unreadable.includes(section) && <p>{records.absent.includes(section) ? t.absent : t.none}</p>}
        </details>
      );
    })}
    <p>{t.note}</p>
  </>;
}
