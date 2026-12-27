"use client";
import { useState } from "react";
import { extendedDiagnosticsCopy } from "../../lib/extended-diagnostics-copy.js";
import { type AppLocale } from "../../lib/product-app-copy.js";
import styles from "./app-v2.module.css";

export default function ExtendedDiagnosticsConsent({ locale, granted, onChange }: Readonly<{
  locale: AppLocale;
  granted: boolean;
  onChange: (next: boolean) => boolean;
}>) {
  const [notSaved, setNotSaved] = useState(false);
  const [title, body, label, storageBlocked, privacy] = extendedDiagnosticsCopy[locale];
  return (
    <aside className={styles.betaNotice} lang={locale} aria-label={title}>
      <details>
        <summary>{title}</summary>
        <p>{body} <a href={"/privacy?lang=" + locale}>{privacy}</a></p>
        <label className={styles.consentRow}>
          <input type="checkbox" checked={granted} onChange={(event) => {
            const wanted = event.target.checked;
            setNotSaved(onChange(wanted) !== wanted);
          }} />
          <span>{label}</span>
        </label>
        {notSaved ? <p role="status">{storageBlocked}</p> : null}
      </details>
    </aside>
  );
}
