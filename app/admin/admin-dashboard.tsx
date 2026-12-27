"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./admin.module.css";
import { type AdminAttempt } from "../../lib/admin-card-attempts.js";
import { dailyCardResults, describeCountries, explainAttempt, stageLabel, summarizeCardHealth, type Tally } from "../../lib/admin-attempt-insight.js";
import { formatTachoCommandVersionBadge } from "../../lib/product-version.js";

type Overview = Readonly<{
  status: "ready";
  generatedAt: number;
  windowDays: number;
  product: Readonly<{
    sessions: number;
    totalEvents: number;
    landingViews: number;
    appOpens: number;
    trialStarts: number;
    trialSuccesses: number;
    trialErrors: number;
    openAppClicks: number;
    guideClicks: number;
    localeChanges: number;
    lastEventAt: number | null;
    sources: Readonly<Record<string, number>>;
    locales: Readonly<Record<string, number>>;
    countries: readonly Readonly<{ country: string | null; sessions: number; appSessions: number }>[];
    daily: readonly Readonly<{ day: string; landingViews: number; appOpens: number }>[];
  }>;
  technical: Readonly<{
    attempts: number;
    totalEvents: number;
    lastEventAt: number | null;
    outcomes: Readonly<Record<string, number>>;
    attemptLimit: number;
    attemptDetails: readonly AdminAttempt[];
  }>;
  privacy: Readonly<{
    aggregateOnly: boolean;
    productRetentionDays: number;
    technicalRetentionDays: number;
    technicalAttemptDetails: boolean;
  }>;
}>;

const formatNumber = (value: number) => new Intl.NumberFormat("sr-RS").format(value);
const formatTime = (value: number | null) =>
  value
    ? new Intl.DateTimeFormat("sr-RS", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value * 1000))
    : "Nema podataka";

const formatClock = (value: number) =>
  new Intl.DateTimeFormat("sr-RS", { timeStyle: "medium" }).format(new Date(value * 1000));
const formatDuration = (ms: number | null) => {
  if (ms === null) return "nije zabeleženo";
  if (ms < 1000) return ms + " ms";
  const total = Math.round(ms / 1000);
  return total < 60
    ? (ms / 1000).toLocaleString("sr-RS", { maximumFractionDigits: 1 }) + " s"
    : Math.floor(total / 60) + " min " + (total % 60) + " s";
};
const hex = (value: number) => "0x" + value.toString(16).padStart(2, "0").toUpperCase();
const formatPercent = (value: number | null) => value === null ? "—" : value + " %";
const WINDOWS = [[1, "24 sata"], [7, "7 dana"], [30, "30 dana"], [60, "60 dana"]] as const;
const FILTERS = [["all", "Svi"], ["failed", "Prekinuti"], ["complete", "Uspešni"], ["card", "Kartica"], ["live", "LIVE"]] as const;
type AttemptFilter = typeof FILTERS[number][0];
const EVENT_LABELS: Readonly<Record<string, string>> = {
  connect_start: "Početak povezivanja", transport_ready: "Veza je spremna", tester_present: "Tahograf se javio",
  did_read: "Pročitana LIVE vrednost", snapshot_complete: "LIVE očitavanje završeno", snapshot_partial: "LIVE očitavanje delimično",
  error: "Greška", disconnected: "Veza prekinuta",
  card_preparation_start: "Početak pripreme", card_preparation_progress: "Priprema", card_preparation_error: "Priprema prekinuta",
  card_read_start: "Početak čitanja kartice", card_transfer_progress: "Prijem paketa", card_transfer_complete: "Prenos završen",
  card_transfer_error: "Prenos prekinut", card_pipeline_complete: "Kartica obrađena", card_pipeline_error: "Obrada nije uspela",
};
const isStopped = (item: AdminAttempt) => ["failed", "no_terminal_event", "transfer_complete"].includes(item.status);

function TallyTable({ title, rows }: Readonly<{ title: string; rows: readonly Tally[] }>) {
  return (
    <div>
      <h3 className={styles.subhead}>{title}</h3>
      {rows.length === 0 ? <p className={styles.meta}>Još nema podataka.</p> : (
        <table className={styles.table}>
          <thead><tr><th scope="col">Naziv</th><th scope="col">Pokušaja</th><th scope="col">Stalo</th><th scope="col">Uspešnost</th></tr></thead>
          <tbody>{rows.slice(0, 12).map((row) => (
            <tr key={row.key}><th scope="row">{row.key}</th><td>{formatNumber(row.total)}</td><td>{formatNumber(row.failed)}</td><td>{formatPercent(row.complete + row.failed ? Math.round(row.complete / (row.complete + row.failed) * 100) : null)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [mode, setMode] = useState<"loading" | "login" | "ready" | "unavailable">("loading");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [selectedAttemptCode, setSelectedAttemptCode] = useState<string | null>(null);
  const [attemptFilter, setAttemptFilter] = useState<AttemptFilter>("all");
  const [days, setDays] = useState<number>(30);
  const [codeFilter, setCodeFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  const load = useCallback(async (windowDays: number) => {
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      const response = await fetch("/api/admin/overview?days=" + windowDays, { cache: "no-store" });
      if (response.status === 401) {
        setOverview(null);
        setMode("login");
        return;
      }
      if (!response.ok) throw new Error("overview unavailable");
      setOverview(await response.json() as Overview);
      setDays(windowDays);
      setMode("ready");
    } catch {
      // Keep the last good numbers on screen; say that they were not refreshed.
      setRefreshFailed(true);
      setMode((current) => current === "ready" ? "ready" : "unavailable");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const response = await fetch("/api/admin/overview?days=30", { cache: "no-store" });
        if (cancelled) return;
        if (response.status === 401) {
          setOverview(null);
          setMode("login");
          return;
        }
        if (!response.ok) {
          setMode("unavailable");
          return;
        }
        const payload = await response.json() as Overview;
        if (cancelled) return;
        setOverview(payload);
        setMode("ready");
      } catch {
        if (!cancelled) setMode("unavailable");
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key }),
      });
      if (!response.ok) {
        setError(response.status === 503 ? "Admin pristup još nije konfigurisan." : "Pristupni ključ nije prihvaćen.");
        return;
      }
      setKey("");
      await load(days);
    } catch {
      setError("Admin servis trenutno nije dostupan.");
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    setOverview(null);
    setMode("login");
  };

  const maxDaily = useMemo(() => {
    if (!overview) return 1;
    return Math.max(1, ...overview.product.daily.map((row) => Math.max(row.landingViews, row.appOpens)));
  }, [overview]);
  const health = useMemo(() => summarizeCardHealth(overview?.technical.attemptDetails ?? []), [overview]);
  const cardDays = useMemo(() => overview
    ? dailyCardResults(overview.technical.attemptDetails, Math.max(7, overview.windowDays), overview.generatedAt) : [], [overview]);
  const countries = useMemo(() => describeCountries(overview?.product.countries ?? []), [overview]);

  if (mode === "loading") {
    return <main className={styles.center}><div className={styles.loader}>TachoCommand Admin</div></main>;
  }

  if (mode === "login") {
    return (
      <main className={styles.center}>
        <section className={styles.loginCard}>
          <div className={styles.brand}><span>TC</span><div><small>PRIVATE CONTROL PLANE</small><strong>TachoCommand Admin</strong><small>{formatTachoCommandVersionBadge()}</small></div></div>
          <h1>Super-user cockpit</h1>
          <p>Agregatni podaci i anonimni tehnički pokušaji. Bez imena vozača, brojeva kartica, registracija, lokacije ili raw tahografskih podataka.</p>
          <form onSubmit={login}>
            <label htmlFor="admin-key">Admin access key</label>
            <input id="admin-key" type="password" value={key} onChange={(event) => setKey(event.target.value)} autoComplete="current-password" required minLength={24} />
            <button type="submit" disabled={submitting}>{submitting ? "Proveravam…" : "Otvori cockpit"}</button>
          </form>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
        </section>
      </main>
    );
  }

  if (mode === "unavailable" || !overview) {
    return (
      <main className={styles.center}>
        <section className={styles.loginCard}>
          <h1>Admin trenutno nije spreman.</h1>
          <p>Auth secret ili analytics storage još nije dostupan na ovom deployment-u.</p>
          <button type="button" onClick={() => void load(days)}>Pokušaj ponovo</button>
        </section>
      </main>
    );
  }

  const attempts = overview.technical.attemptDetails ?? [];
  const query = search.trim().toUpperCase();
  const visibleAttempts = attempts.filter((item) =>
    (attemptFilter === "all" || (attemptFilter === "failed" ? isStopped(item)
      : attemptFilter === "complete" ? item.status === "complete" : item.kind === attemptFilter))
    && (!codeFilter || (item.kind === "card" && isStopped(item) && item.diagnostic.code === codeFilter))
    && (!query || item.attemptCode.includes(query)));
  const selectedAttempt = visibleAttempts.find((item) => item.attemptCode === selectedAttemptCode) ?? visibleAttempts[0];
  const statusLabel = (status: string) => status === "partial" ? "Delimično" : status === "complete" ? "Završeno" : status === "failed" ? "Greška" : status === "cancelled" ? "Otkazano" : status === "in_progress" ? "U toku" : status === "transfer_complete" ? "Prenos završen" : "Kraj nije zabeležen";
  const statusClass = (status: string) => status === "complete" ? styles.statusOk : status === "failed" ? styles.statusFail : styles.statusPending;
  const stopped = health.failed + health.open;
  const details = selectedAttempt?.details ?? null;
  const allRows: readonly (readonly [string, string | null])[] = selectedAttempt ? [
    ["Trajanje", formatDuration(selectedAttempt.durationMs ?? (selectedAttempt.lastAt - selectedAttempt.startedAt) * 1000)],
    ["Preneto", (selectedAttempt.byteCount / 1000).toLocaleString("sr-RS", { maximumFractionDigits: 1 }) + " KB"],
    ["Povezivanje", details?.connectMs != null ? formatDuration(details.connectMs) : null],
    ["Čekanje prvog paketa", details?.firstPacketMs != null ? formatDuration(details.firstPacketMs) : null],
    ["Prenos paketa", details?.transferMs != null ? formatDuration(details.transferMs) : null],
    ["Najduža pauza između paketa", details?.maxPacketGapMs != null ? formatDuration(details.maxPacketGapMs) : null],
    ["Od poslednjeg paketa do kraja", details?.packetIdleMs != null ? formatDuration(details.packetIdleMs) : null],
    ["Zatražen / potvrđen paket", details?.ackRequested != null ? details.ackRequested + " / " + (details.ackWritten ?? "—") : null],
    ["Tahograf tražio čekanje", details?.pendingResponses != null ? details.pendingResponses + "×" : null],
    ["Bluetooth poruka primljeno", details?.notifications != null ? formatNumber(details.notifications) : null],
    ["Zanemarenih poruka", details?.ignoredMessages != null ? formatNumber(details.ignoredMessages) : null],
    ["Slanja na čekanju", details?.queuedWrites != null ? formatNumber(details.queuedWrites) : null],
    ["Bluetooth veza na kraju", details?.connected != null ? (details.connected ? "povezan" : "prekinuta") : null],
    ["Odlazak u pozadinu", details?.hiddenCount != null ? details.hiddenCount + "×" : null],
    ["Vezu prekinuo", details?.endedBy ? (details.endedBy === "tachograph" ? "tahograf" : "prekid signala") : null],
    ["Poslednji odgovor tahografa", details?.lastResponseSid != null ? hex(details.lastResponseSid) + (details.lastResponseNrc != null ? " / kod " + hex(details.lastResponseNrc) : "") : null],
    ["Čekanja na dozvolu za slanje", details?.creditWaits != null ? details.creditWaits + "×" : null],
    ["Zastoja dužih od 2 s", details?.slowGaps != null ? details.slowGaps + "×" : null],
    ["Prosek po paketu", details?.transferMs != null && selectedAttempt.packetCount > 1 ? formatDuration(Math.round(details.transferMs / (selectedAttempt.packetCount - 1))) : null],
    ["Pokušaj u poseti", details?.attemptInVisit != null ? details.attemptInVisit + "." : null],
    ["Baterija", details?.batteryPercent != null ? "oko " + details.batteryPercent + " %" + (details.charging ? ", puni se" : "") : null],
    ["Mreža", details?.online != null ? (details.online ? details.network ?? "povezan" : "bez interneta") : null],
    ["Zaključavanje ekrana", details?.screenLock ? ({ held: "radilo", released: "prekinuto", refused: "odbijeno", unsupported: "nije podržano" })[details.screenLock] : null],
    ["Verzija aplikacije", details?.appVersion ? details.appVersion + (details.buildSha ? " · " + details.buildSha.slice(0, 12) : "") : null],
    ["Telefon", details?.phoneModel ?? null],
    ["Android", details?.androidVersion ?? null],
    ["Pregledač", details?.browser ?? null],
    ["Tahograf", details?.tachograph === "other" ? "drugi model" : details?.tachograph ?? null],
    ["Pročitano dana", details?.daysRead != null ? formatNumber(details.daysRead) : null],
    ["Nečitljivih dana", details?.unreadableDays != null ? formatNumber(details.unreadableDays) : null],
  ] : [];
  const technicalRows = allRows.filter((row) => row[1] !== null);
  const cards = [
    ["Očitavanja kartice", formatNumber(health.total), `${formatNumber(health.cancelled)} otkazano, ${formatNumber(health.running)} u toku`],
    ["Uspešnost", formatPercent(health.successRate), `${formatNumber(health.complete)} uspešnih`],
    ["Stalo pre kraja", formatNumber(stopped), `${formatNumber(health.failed)} sa greškom, ${formatNumber(health.open)} bez kraja`],
    ["Tipično trajanje", health.medianDurationMs === null ? "—" : formatDuration(health.medianDurationMs), health.medianPackets === null ? "uspešnog očitavanja" : `oko ${formatNumber(health.medianPackets)} paketa`],
    ["LIVE povezivanje", formatPercent(health.live.successRate), `${formatNumber(health.live.ok)} od ${formatNumber(health.live.total)}`],
    ["Posete", formatNumber(overview.product.sessions), `${formatNumber(overview.product.appOpens)} otvaranja aplikacije`],
  ] as const;
  const maxCardDay = Math.max(1, ...cardDays.map((row) => row.complete + row.stopped));
  const maxReason = Math.max(1, ...health.reasons.map((row) => row.count));
  const maxBucket = Math.max(1, ...health.buckets.map((row) => row.count));
  const dayLabel = (day: string) => day.slice(8) + "." + day.slice(5, 7) + ".";
  const labelEvery = Math.ceil(cardDays.length / 10);

  return (
    <main className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}><span>TC</span><div><small>PRIVATE CONTROL PLANE</small><strong>TachoCommand Admin</strong><small>{formatTachoCommandVersionBadge()}</small></div></div>
        <div className={styles.topActions}>
          <span className={styles.safeBadge}>PRIVACY SAFE</span>
          <button type="button" disabled={refreshing} onClick={() => void load(days)}>{refreshing ? "Učitavam…" : "Osveži"}</button>
          <button type="button" onClick={() => void logout()}>Odjava</button>
        </div>
      </header>

      <section className={styles.controls}>
        <h1>Očitavanja i greške</h1>
        <div className={styles.attemptFilters} role="group" aria-label="Period">
          {WINDOWS.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={overview.windowDays === value} disabled={refreshing} onClick={() => { setCodeFilter(null); void load(value); }}>{label}</button>
          ))}
        </div>
        <p className={styles.meta}>
          Stanje od {formatTime(overview.generatedAt)}. Poslednji tehnički signal: {formatTime(overview.technical.lastEventAt)}.
          {" "}Očitavanja sa probne adrese se ne beleže i ne mogu da se pojave ovde.
        </p>
        {refreshFailed ? <p className={styles.error} role="alert">Osvežavanje nije uspelo. Prikazani su prethodni podaci.</p> : null}
        {overview.technical.attempts > attempts.length ? (
          <p className={styles.meta}>Brojevi o očitavanjima obuhvataju {formatNumber(attempts.length)} najnovijih od {formatNumber(overview.technical.attempts)} pokušaja.</p>
        ) : null}
      </section>

      <div className={refreshing ? styles.stale : undefined}>
      <section className={styles.metricGrid} aria-label="Ključni brojevi">
        {cards.map(([label, value, hint]) => (
          <article key={label} className={styles.metricCard}><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>
        ))}
      </section>

      <section className={styles.panelGrid}>
        <article className={styles.panel + " " + styles.wide}>
          <div className={styles.panelTitle}><h2>Očitavanja kartice po danima</h2><span>vreme ovog uređaja</span></div>
          <div className={styles.legend}><span><i className={styles.markOk} />Uspešno</span><span><i className={styles.markStop} />Stalo pre kraja</span></div>
          <div className={styles.columns}>
            {cardDays.map((row, index) => (
              <div className={styles.column} key={row.day} tabIndex={0} role="img" aria-label={`${dayLabel(row.day)} uspešno ${row.complete}, stalo ${row.stopped}`}>
                <div className={styles.stack}>
                  {row.stopped > 0 ? <b className={styles.markStop} style={{ height: `${(row.stopped / maxCardDay) * 100}%` }} /> : null}
                  {row.complete > 0 ? <b className={styles.markOk} style={{ height: `${(row.complete / maxCardDay) * 100}%` }} /> : null}
                </div>
                <span className={styles.tick}>{index % labelEvery === 0 ? dayLabel(row.day) : ""}</span>
                <span className={styles.tip}><strong>{dayLabel(row.day)}</strong><span>{row.complete} uspešno</span><span>{row.stopped} stalo</span></span>
              </div>
            ))}
          </div>
        </article>

        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Zašto očitavanja staju</h2><span>{formatNumber(stopped)} ukupno</span></div>
          {health.reasons.length === 0 ? <p className={styles.meta}>U ovom periodu nijedno očitavanje kartice nije stalo.</p> : (
            <ul className={styles.reasons}>{health.reasons.map((row) => (
              <li key={row.code}>
                <button type="button" aria-pressed={codeFilter === row.code} onClick={() => {
                  setCodeFilter(codeFilter === row.code ? null : row.code); setAttemptFilter("all"); setSearch(""); setSelectedAttemptCode(null);
                }}>
                  <span className={styles.reasonText}>{row.label}</span><strong>{formatNumber(row.count)}</strong>
                  <i style={{ width: `${(row.count / maxReason) * 100}%` }} />
                  <small>Kod {row.code} · obično posle {formatNumber(row.medianPackets ?? 0)} paketa · poslednji put {formatTime(row.lastAt)}</small>
                </button>
              </li>
            ))}</ul>
          )}
          <p className={styles.meta}>Izaberi razlog da vidiš samo ta očitavanja u listi ispod.</p>
        </article>

        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Na kom paketu staju</h2><span>broj očitavanja</span></div>
          <div className={styles.buckets}>
            {health.buckets.map((row) => (
              <div key={row.label}><span>{row.label}</span><div><i style={{ width: `${(row.count / maxBucket) * 100}%` }} /></div><strong>{formatNumber(row.count)}</strong></div>
            ))}
          </div>
          <p className={styles.meta}>
            {health.withDetails > 0
              ? `Aplikacija je otišla u pozadinu ili je zatvorena u ${formatNumber(health.backgrounded)} od ${formatNumber(health.withDetails)} očitavanja koja imaju detaljan izveštaj.`
              : "Podatak o odlasku aplikacije u pozadinu postoji samo za očitavanja sa verzijom 2026.12.27-beta.1 ili novijom."}
          </p>
        </article>
      </section>

      <section className={styles.diagnosticPanel}>
        <div className={styles.panelTitle}><h2>Lista pokušaja</h2><span>{formatNumber(visibleAttempts.length)} prikazano</span></div>
        <div className={styles.listControls}>
          <div className={styles.attemptFilters} role="group" aria-label="Filter pokušaja">
            {FILTERS.map(([value, label]) =>
              <button type="button" key={value} aria-pressed={attemptFilter === value} onClick={() => setAttemptFilter(value)}>{label}</button>
            )}
            {codeFilter ? <button type="button" aria-pressed="true" onClick={() => setCodeFilter(null)}>Kod {codeFilter} ×</button> : null}
          </div>
          <label className={styles.search}>TC oznaka <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="TC-" /></label>
        </div>
        <div className={styles.diagnosticWorkspace}>
          <div className={styles.attemptList} aria-label="Pokušaji">
            {visibleAttempts.length === 0 ? <p>Nema pokušaja za izabrani period i filter.</p> : visibleAttempts.map((attempt) => (
              <button
                type="button" key={attempt.attemptCode}
                className={styles.attemptPick}
                aria-pressed={selectedAttempt?.attemptCode === attempt.attemptCode}
                onClick={() => setSelectedAttemptCode(attempt.attemptCode)}
              >
                <span className={styles.pickTop}><b className={styles.diagnosticCode}>{attempt.diagnostic.code}</b><strong>{attempt.diagnostic.label}</strong></span>
                <span className={styles.pickMeta}>{attempt.kind === "card" ? `Kartica · ${formatNumber(attempt.packetCount)} paketa` : "LIVE"} · {statusLabel(attempt.status)}{attempt.details?.phoneModel ? " · " + attempt.details.phoneModel : ""}</span>
                <span className={styles.pickMeta}>{formatTime(attempt.lastAt)} · {attempt.attemptCode}</span>
                {["099", "037"].includes(attempt.diagnostic.code) && (
                  <span className={styles.pickMeta}>Signal: {attempt.errorCode ?? "nije zabeležen"} · Poslednja faza: {attempt.lastConfirmedStage ?? attempt.stage ?? attempt.phase ?? "nije zabeležena"}</span>
                )}
              </button>
            ))}
          </div>
          <div className={styles.attemptDetail}>
            {selectedAttempt ? <>
              <div className={styles.attemptHead}>
                <h3><span className={styles.diagnosticCode}>{selectedAttempt.diagnostic.code}</span> {selectedAttempt.diagnostic.label}</h3>
                <span className={statusClass(selectedAttempt.status)}>{statusLabel(selectedAttempt.status)}</span>
              </div>
              <p className={styles.meta}>{selectedAttempt.attemptCode} · {selectedAttempt.kind === "card" ? "Očitavanje kartice" : "LIVE povezivanje"} · početak {formatTime(selectedAttempt.startedAt)}</p>
              <h4>Šta se desilo</h4>
              <ul className={styles.facts}>{explainAttempt(selectedAttempt).map((fact) => <li key={fact}>{fact}</li>)}</ul>
              <p className={styles.meta}>
                Stalo na koraku: {stageLabel(selectedAttempt.stage)} · poslednji potvrđen: {stageLabel(selectedAttempt.lastConfirmedStage)} · signal: {selectedAttempt.errorCode ?? "nije zabeležen"}
              </p>
              <h4>Tehnički podaci</h4>
              <dl className={styles.specs}>{technicalRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              <h4>Tok događaja</h4>
              <ol className={styles.eventTimeline}>{selectedAttempt.events.slice().reverse().map((item, index) =>
                <li key={item.event + item.at + index}>
                  <time>{item.elapsedMs !== null ? "+" + formatDuration(item.elapsedMs) : formatClock(item.at)}</time>
                  <span>{EVENT_LABELS[item.event] ?? item.event}{item.packetCount > 0 ? " · " + formatNumber(item.packetCount) + " paketa" : ""}{item.stage ? " · " + stageLabel(item.stage) : ""}{item.errorCode ? " · " + item.errorCode : ""}</span>
                </li>
              )}</ol>
              <p className={styles.meta}>Datum i sat su vreme prijema na serveru. Ako je telefon bio bez interneta, izveštaj stiže kasnije.</p>
            </> : <p>Izaberi pokušaj sa liste.</p>}
          </div>
        </div>
      </section>

      <section className={styles.panelGrid}>
        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Države</h2><span>broj poseta</span></div>
          {countries.rows.length === 0 ? <p className={styles.meta}>Država se beleži tek od verzije 2026.12.27-beta.1.</p> : <>
            <div className={styles.split}><span><strong>{formatNumber(countries.eu)}</strong> iz EU</span><span><strong>{formatNumber(countries.outsideEu)}</strong> van EU</span></div>
            <table className={styles.table}>
              <thead><tr><th scope="col">Država</th><th scope="col">Posete</th><th scope="col">Aplikacija</th></tr></thead>
              <tbody>{countries.rows.slice(0, 25).map((row) => (
                <tr key={row.country}><th scope="row">{row.name}</th><td>{formatNumber(row.sessions)}</td><td>{formatNumber(row.appSessions)}</td></tr>
              ))}</tbody>
            </table>
          </>}
          {countries.unknown > 0 ? <p className={styles.meta}>Bez zabeležene države: {formatNumber(countries.unknown)}.</p> : null}
        </article>

        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Put do aplikacije</h2><span>broj događaja</span></div>
          <div className={styles.rows}>
            <div><span>Otvorena početna strana</span><strong>{formatNumber(overview.product.landingViews)}</strong></div>
            <div><span>Klik na „Otvori aplikaciju“</span><strong>{formatNumber(overview.product.openAppClicks)}</strong></div>
            <div><span>Otvoren vodič</span><strong>{formatNumber(overview.product.guideClicks)}</strong></div>
            <div><span>Otvorena aplikacija</span><strong>{formatNumber(overview.product.appOpens)}</strong></div>
            <div><span>Pokušaj čitanja kartice</span><strong>{formatNumber(health.total)}</strong></div>
            <div><span>Uspešno pročitana kartica</span><strong>{formatNumber(health.complete)}</strong></div>
          </div>
          <p className={styles.meta}>Jedna poseta nije isto što i jedna osoba.</p>
        </article>

        <article className={styles.panel + " " + styles.wide}>
          <div className={styles.panelTitle}><h2>Telefoni, tahografi i verzije</h2><span>očitavanja kartice</span></div>
          <div className={styles.tallyGrid}>
            <TallyTable title="Telefon" rows={health.phones} />
            <TallyTable title="Tahograf" rows={health.tachographs} />
            <TallyTable title="Android" rows={health.androids} />
            <TallyTable title="Pregledač" rows={health.browsers} />
            <TallyTable title="Verzija aplikacije" rows={health.versions} />
          </div>
          <p className={styles.meta}>Telefon, Android, pregledač, baterija, mreža i tahograf vide se samo kod vozača koji su uključili proširenu dijagnostiku.</p>
        </article>

        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Posećenost po danima</h2><span>UTC</span></div>
          <div className={styles.legend}><span><i />Početna strana</span><span><i className={styles.appLegend} />Aplikacija</span></div>
          <div className={styles.dailyChart}>
            {overview.product.daily.length === 0 ? <p>Nema podataka.</p> : overview.product.daily.map((row) => (
              <div className={styles.dayColumn} key={row.day} title={`${dayLabel(row.day)} početna ${row.landingViews}, aplikacija ${row.appOpens}`}>
                <div className={styles.bars}>
                  <i style={{ height: `${(row.landingViews / maxDaily) * 100}%` }} />
                  <b style={{ height: `${(row.appOpens / maxDaily) * 100}%` }} />
                </div>
                <span>{dayLabel(row.day)}</span>
              </div>
            ))}
          </div>
        </article>

        <article className={styles.panel}>
          <div className={styles.panelTitle}><h2>Izvori i jezici</h2><span>broj događaja</span></div>
          <div className={styles.twoLists}>
            <div className={styles.rows}>
              {Object.entries(overview.product.sources).map(([source, count]) => <div key={source}><span>{source}</span><strong>{formatNumber(count)}</strong></div>)}
            </div>
            <div className={styles.rows}>
              {Object.entries(overview.product.locales).map(([locale, count]) => <div key={locale}><span>{locale.toUpperCase()}</span><strong>{formatNumber(count)}</strong></div>)}
            </div>
          </div>
        </article>

        <article className={styles.panel + " " + styles.wide}>
          <div className={styles.panelTitle}><h2>Šta ovde ne postoji</h2></div>
          <ul className={styles.privacyList}>
            <li>nema identiteta vozača</li>
            <li>nema brojeva kartica ili registracija</li>
            <li>nema vožnje, pauza ni drugog sadržaja kartice</li>
            <li>nema GPS lokacije ni grada, samo država posete</li>
            <li>nema IP adrese</li>
          </ul>
          <p className={styles.meta}>Podaci o korišćenju čuvaju se {overview.privacy.productRetentionDays} dana, a tehnički izveštaji {overview.privacy.technicalRetentionDays} dana.</p>
        </article>
      </section>
      </div>
    </main>
  );
}
