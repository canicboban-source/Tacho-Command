"use client";
import { useEffect, useState } from "react";
import { type DiagnosticsConsent, readDiagnosticsConsent, writeDiagnosticsConsent } from "../../lib/diagnostics-consent.js";
import { diagnosticsConsentCopy } from "../../lib/diagnostics-consent-copy.js";
import { dropReportsWithoutConsent } from "../../lib/technical-telemetry-client.js";
import { type AppLocale } from "../../lib/product-app-copy.js";
import styles from "./app-v2.module.css";

/** Asked once, before the first read. Afterwards it folds into one line where the choice can be changed. */
export default function DiagnosticsQuestion({ locale }: Readonly<{ locale: AppLocale }>) {
  // undefined: the saved choice has not been read yet.
  const [choice, setChoice] = useState<DiagnosticsConsent | undefined>(undefined);
  const [notSaved, setNotSaved] = useState(false);
  useEffect(() => { queueMicrotask(() => setChoice(readDiagnosticsConsent())); }, []);
  if (choice === undefined) return null;

  const t = diagnosticsConsentCopy[locale];
  const choose = (granted: boolean) => {
    const wanted = granted ? "granted" : "declined";
    const saved = writeDiagnosticsConsent(granted);
    if (saved !== "granted") dropReportsWithoutConsent();
    setNotSaved(saved !== wanted);
    setChoice(saved === "granted" ? "granted" : "declined");
  };
  const text = <p>{t.body} <a href={"/privacy?lang=" + locale}>{t.privacy}</a></p>;

  if (choice === null) return (
    <aside className={styles.betaNotice} lang={locale} aria-label={t.title}>
      <div className={styles.question}>
        <strong>{t.title}</strong>
        {text}
        <div className={styles.choices}>
          <button type="button" onClick={() => choose(true)}>{t.yes}</button>
          <button type="button" onClick={() => choose(false)}>{t.no}</button>
        </div>
      </div>
    </aside>
  );
  return (
    <aside className={styles.betaNotice} lang={locale} aria-label={t.title}>
      <details>
        <summary>{choice === "granted" ? t.on : t.off}</summary>
        {text}
        <div className={styles.choices}>
          <button type="button" onClick={() => choose(choice !== "granted")}>{choice === "granted" ? t.turnOff : t.yes}</button>
        </div>
      </details>
      {notSaved ? <p className={styles.question} role="status">{t.notSaved}</p> : null}
    </aside>
  );
}
