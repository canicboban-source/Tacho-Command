// Turns recorded signals into plain sentences for the admin panel.
// Each sentence states what was observed; a likely cause is always worded as a possibility.
const seconds = (ms) => (ms / 1000).toLocaleString("sr-RS", { maximumFractionDigits: 1 }) + " s";

const STAGE_LABELS = Object.freeze({
  preparation_requested: "zatraženo očitavanje",
  live_idle_wait: "čekanje da se LIVE provera završi",
  live_validation: "provera LIVE veze",
  stationary_check: "provera da vozilo stoji",
  stationary_confirmed: "potvrđeno da vozilo stoji",
  live_teardown: "zatvaranje LIVE veze",
  card_ready: "spremno za karticu",
  connecting: "povezivanje",
  connected: "povezano",
  discovering: "traženje servisa za preuzimanje",
  notifications: "uključivanje obaveštenja",
  start_communication: "početak komunikacije",
  start_session: "otvaranje sesije",
  request_upload: "zahtev za preuzimanje",
  waiting_first_packet: "čekanje prvog paketa",
  receiving: "prijem paketa",
  transfer_received: "svi paketi primljeni",
  transfer_exit: "zatvaranje prenosa",
  stop_communication: "kraj komunikacije",
  transport_complete: "prenos završen",
});
export const stageLabel = (stage) => STAGE_LABELS[stage] ?? (stage && stage !== "none" ? stage : "nije zabeležen");

const STEP_LABELS = Object.freeze({
  "command:write_start": "telefon šalje komandu", "command:write_complete": "komanda poslata",
  "command:write_timeout": "komanda nije otišla na vreme", "command:write_failed": "slanje komande nije uspelo",
  "credit:write_start": "telefon šalje dozvolu za slanje", "credit:write_complete": "dozvola poslata",
  "credit:write_timeout": "dozvola nije otišla na vreme", "credit:write_failed": "slanje dozvole nije uspelo",
  "server_credit:wait": "čekanje dozvole tahografa", "server_credit:received": "stigao signal za protok od tahografa",
  "ddp:response": "stigao odgovor tahografa", "ddp:ignored": "poruka preskočena", "fifo:invalid_fragment": "neispravan deo poruke",
  "card:packet": "stigao paket kartice", "card:response_pending": "tahograf traži čekanje",
  "ack:requested": "zatražen sledeći paket", "ack:write_complete": "zahtev za paket poslat", "gatt:disconnected": "Bluetooth veza pukla",
});
export const stepLabel = (step) => STEP_LABELS[step] ?? step;

export function explainAttempt(attempt) {
  const d = attempt.details ?? {};
  const failed = attempt.status === "failed";
  const open = attempt.status === "no_terminal_event" || attempt.status === "transfer_complete";
  const packets = attempt.packetCount;
  const card = attempt.kind === "card";
  const facts = [];
  const add = (text) => { facts.push(text); };

  if (attempt.status === "complete") {
    add(card ? `Primljeno je svih ${packets} paketa i kartica je obrađena.` : "Tahograf je povezan i LIVE podaci su pročitani.");
    if (attempt.errorCode === "storage_error") add("Kartica je pročitana, ali pregledač nije uspeo da je sačuva na telefonu.");
  } else if (attempt.status === "in_progress") {
    add("Očitavanje je možda još u toku: poslednji signal je mlađi od dva minuta.");
  } else if (attempt.status === "cancelled") {
    add(card && packets > 0
      ? `Očitavanje je otkazano u aplikaciji posle ${packets} paketa. To nije greška.`
      : "Očitavanje je otkazano u aplikaciji pre prvog paketa. To nije greška.");
  } else if (attempt.status === "partial") {
    add("Tahograf je povezan, ali deo LIVE vrednosti nije stigao.");
  } else {
    if (card) add(packets > 0
      ? `Prenos je stao posle ${open ? "najmanje " : ""}${packets} paketa.`
      : "Nijedan paket kartice nije stigao.");
    if (attempt.errorCode === "peer_closed") add("Tahograf je sam zatvorio prenos.");
    if (attempt.errorCode === "disconnected") add("Bluetooth veza je pukla tokom rada.");
    if (attempt.errorCode === "packet_idle_timeout") add("Tahograf je prestao da šalje pakete, a aplikacija je odustala posle čekanja.");
    if (attempt.errorCode === "first_packet_timeout") add("Tahograf je prihvatio zahtev, ali nije poslao prvi paket.");
    if (attempt.errorCode === "negative_response") add("Tahograf je odbio zahtev" + (attempt.nrc != null ? " (NRC 0x" + attempt.nrc.toString(16).padStart(2, "0").toUpperCase() + ")." : "."));
  }

  if (failed || open) {
    if (d.endedBy === "tachograph" && attempt.errorCode !== "peer_closed") add("Tahograf je poslao znak da zatvara prenos.");
    if (d.endedBy === "link") add("Veza je pukla između telefona i tahografa, bez poruke da je tahograf zatvara. Moguće je da su bili udaljeni, da je bilo smetnji ili da je Bluetooth isključen.");
    if (Number.isInteger(d.lastResponseNrc)) add(`Poslednji odgovor tahografa bio je kod 0x${d.lastResponseNrc.toString(16).padStart(2, "0").toUpperCase()}${d.lastResponseNrc === 0x78 ? ", što znači: sačekaj, još radim" : ""}.`);
    if (Number.isInteger(d.ackRequested)) {
      if (d.ackWritten === d.ackRequested) add(`Telefon je potvrdio prijem i zatražio paket ${d.ackRequested}, ali on nije stigao.`);
      else add(`Potvrda za paket ${d.ackRequested} nije otišla sa telefona${d.serverCredits === 0 ? ", jer tahograf nije dao dozvolu za slanje" : ""}.`);
    }
    if (d.connected === false) add("U trenutku greške telefon više nije bio povezan sa tahografom.");
    if (d.connected === true && failed) add("U trenutku greške Bluetooth veza je još postojala.");
    if (d.activeWrite) add("Slanje podatka ka tahografu nije bilo završeno.");
  }
  if (d.pageClosed) add("Stranica je zatvorena ili napuštena pre kraja.");
  if (d.hiddenCount > 0) add(`Aplikacija je tokom očitavanja ${d.hiddenCount}× otišla u pozadinu. Moguće je da je otvoren drugi program, stigao poziv ili pritisnuto dugme za ekran. To nije dokaz da je prekid nastao zbog toga.`);
  if (failed && d.hiddenCount === 0 && packets > 0) add("Aplikacija je sve vreme bila na ekranu, pa gašenje ekrana nije razlog prekida.");
  if (d.screenLock === "refused") add("Telefon nije dozvolio da aplikacija drži ekran uključen, na primer zbog štednje baterije.");
  if (d.screenLock === "unsupported") add("Ovaj pregledač ne ume da drži ekran uključen.");
  if (d.maxPacketGapMs >= 5000) add(`Najduža pauza između dva paketa bila je ${seconds(d.maxPacketGapMs)}.`);
  if ((failed || open) && d.recentPacketMs >= 2 * d.averagePacketMs && d.recentPacketMs >= 500) add(`Prenos je pred kraj usporio: poslednji paketi su stizali na ${seconds(d.recentPacketMs)}, a prosek je ${seconds(d.averagePacketMs)}.`);
  if (d.failedWrites > 0) add(`Slanje sa telefona ka tahografu nije uspelo ${d.failedWrites}×.`);
  if (d.slowGaps > 0) add(`Prenos je ${d.slowGaps}× zastao duže od 2 s.`);
  if (d.previousAttempt) add(`Ovo je ${d.attemptInVisit}. pokušaj u istoj poseti. Prethodni je ${d.previousAttempt}.`);
  if (open && !d.pageClosed) add("Završni izveštaj nije stigao. Telefon je možda zatvorio aplikaciju ili je ostao bez interneta. Dok se telefon ne javi ponovo, broj paketa je tačan na 10.");
  if (failed && card && !attempt.details) add("Ovo je izveštaj starije verzije aplikacije, pa detalji o vezi nisu zabeleženi.");
  return facts;
}

export const PACKET_BUCKETS = Object.freeze([
  ["0", 0, 0], ["1–10", 1, 10], ["11–50", 11, 50], ["51–100", 51, 100],
  ["101–200", 101, 200], ["201–300", 201, 300], ["preko 300", 301, Infinity],
]);

const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};
const share = (part, whole) => whole ? Math.round((part / whole) * 100) : null;

const tally = (items, keyOf) => {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const row = map.get(key) ?? { key, total: 0, complete: 0, failed: 0 };
    row.total += 1;
    if (item.status === "complete") row.complete += 1;
    else if (item.status !== "in_progress" && item.status !== "cancelled") row.failed += 1;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
};

/** Card readings with a known end. Cancelled and running attempts are not failures. */
export function summarizeCardHealth(attempts) {
  const card = attempts.filter((item) => item.kind === "card");
  const complete = card.filter((item) => item.status === "complete");
  const failed = card.filter((item) => item.status === "failed");
  const open = card.filter((item) => item.status === "no_terminal_event" || item.status === "transfer_complete");
  const stopped = [...failed, ...open];
  const live = attempts.filter((item) => item.kind === "live");
  const liveOk = live.filter((item) => item.status === "complete" || item.status === "partial");
  const liveEnded = live.filter((item) => !["cancelled", "in_progress"].includes(item.status));
  const reasons = new Map();
  for (const item of stopped) {
    const row = reasons.get(item.diagnostic.code) ?? { code: item.diagnostic.code, label: item.diagnostic.label, count: 0, lastAt: 0, packets: [] };
    row.count += 1; row.lastAt = Math.max(row.lastAt, item.lastAt); row.packets.push(item.packetCount);
    reasons.set(item.diagnostic.code, row);
  }
  return {
    total: card.length, complete: complete.length, failed: failed.length, open: open.length,
    cancelled: card.filter((item) => item.status === "cancelled").length,
    running: card.filter((item) => item.status === "in_progress").length,
    successRate: share(complete.length, complete.length + stopped.length),
    medianDurationMs: median(complete.map((item) => item.durationMs).filter(Number.isFinite)),
    medianPackets: median(complete.map((item) => item.packetCount)),
    live: { total: live.length, ok: liveOk.length, successRate: share(liveOk.length, liveEnded.length) },
    reasons: [...reasons.values()].map(({ packets, ...row }) => ({ ...row, medianPackets: median(packets) }))
      .sort((a, b) => b.count - a.count),
    buckets: PACKET_BUCKETS.map(([label, min, max]) => ({
      label, count: stopped.filter((item) => item.packetCount >= min && item.packetCount <= max).length,
    })),
    backgrounded: stopped.filter((item) => item.details?.hiddenCount > 0 || item.details?.pageClosed).length,
    withDetails: stopped.filter((item) => item.details).length,
    versions: tally(card, (item) => item.details?.appVersion),
    tachographs: tally(card, (item) => item.details?.tachograph === "other" ? "Drugi model" : item.details?.tachograph),
  };
}

/** One row for every local calendar day in the window, including days without readings. */
export function dailyCardResults(attempts, days, nowSeconds) {
  const key = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const now = new Date(nowSeconds * 1000);
  const rows = Array.from({ length: days }, (_, index) => ({
    day: key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - index))), complete: 0, stopped: 0, other: 0,
  }));
  const byDay = new Map(rows.map((row) => [row.day, row]));
  for (const item of attempts) {
    if (item.kind !== "card") continue;
    const row = byDay.get(key(new Date(item.startedAt * 1000)));
    if (!row) continue;
    if (item.status === "complete") row.complete += 1;
    else if (item.status === "cancelled" || item.status === "in_progress") row.other += 1;
    else row.stopped += 1;
  }
  return rows;
}

const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
export function describeCountries(rows) {
  const names = new Intl.DisplayNames(["sr-Latn"], { type: "region" });
  const opens = (row) => row.landing + row.app;
  const known = rows.filter((row) => row.country);
  const sum = (list) => list.reduce((value, row) => value + opens(row), 0);
  return {
    unknown: sum(rows) - sum(known),
    eu: sum(known.filter((row) => EU.has(row.country))),
    outsideEu: sum(known.filter((row) => !EU.has(row.country))),
    rows: known.map((row) => ({ ...row, name: names.of(row.country) ?? row.country, eu: EU.has(row.country) }))
      .sort((a, b) => opens(b) - opens(a)),
  };
}
