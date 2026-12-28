"use client";
import { useState } from "react";
import { accessCopy } from "../../lib/access-copy.js";
import { type Access, remainingLabel } from "../../lib/access-rules.js";
import { type AppLocale } from "../../lib/product-app-copy.js";
import { type AccessAction } from "./use-access";
import styles from "./app-v2.module.css";

type Act = (action: AccessAction) => Promise<boolean>;

/** One line above the app: what the driver has now and for how long. */
export function AccessNotice({ access, now, locale, open, onToggle, act }: Readonly<{
  access: Access; now: number; locale: AppLocale; open: boolean; onToggle: (open: boolean) => void; act: Act;
}>) {
  const t = accessCopy[locale];
  if (!["not_started", "active", "licensed"].includes(access.status)) return null;
  const title = access.status === "not_started" ? t.trial
    : access.status === "active" ? t.active.replace("{left}", remainingLabel(access.expiresAt ?? 0, now))
      : t.licensed.replace("{date}", new Date((access.expiresAt ?? 0) * 1000).toLocaleDateString(locale));
  return (
    <aside id="access" className={styles.betaNotice} lang={locale} aria-label={title}>
      <details open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
        <summary>{title}</summary>
        {access.status === "licensed" ? <TestTools t={t} act={act} buy={false} /> : <>
          <p>{access.status === "active" ? t.activeBody : t.trialBody}</p>
          <Offer t={t} act={act} />
        </>}
      </details>
    </aside>
  );
}

/** Shown instead of the app while access is ended, being checked or cannot be checked. */
export function AccessWall({ access, locale, act, onRetry }: Readonly<{
  access: Access; locale: AppLocale; act: Act; onRetry: () => void;
}>) {
  const t = accessCopy[locale];
  if (access.status === "loading") return <p role="status">{t.loading}</p>;
  if (access.status === "unavailable") return <section className={styles.wall}>
    <p role="alert">{t.unavailable}</p>
    <div className={styles.choices}><button type="button" onClick={onRetry}>{t.retry}</button></div>
  </section>;
  return <section className={styles.wall}>
    <h1>{t.expired}</h1>
    <p>{t.expiredBody}</p>
    <Offer t={t} act={act} />
  </section>;
}

type Copy = (typeof accessCopy)["sr"];

function Offer({ t, act }: Readonly<{ t: Copy; act: Act }>) {
  return <div className={styles.offer}>
    <strong>{t.offer}</strong>
    <ul>{t.points.map((point) => <li key={point}>{point}</li>)}</ul>
    <p>{t.renew}</p>
    <TestTools t={t} act={act} buy />
  </div>;
}

function TestTools({ t, act, buy }: Readonly<{ t: Copy; act: Act; buy: boolean }>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (action: AccessAction) => {
    setBusy(true);
    setFailed(!await act(action));
    setBusy(false);
  };
  return <>
    <p><b>{t.test}</b></p>
    <div className={styles.choices}>
      {buy && <button type="button" disabled={busy} onClick={() => run("test_buy")}>{t.buy}</button>}
      <button type="button" disabled={busy} onClick={() => run("test_expire")}>{t.expire}</button>
      <button type="button" disabled={busy} onClick={() => run("test_reset")}>{t.reset}</button>
    </div>
    {failed && <p role="alert">{t.unavailable}</p>}
  </>;
}
