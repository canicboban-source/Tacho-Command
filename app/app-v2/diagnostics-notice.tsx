import { diagnosticsNoticeCopy } from "../../lib/diagnostics-notice-copy.js";
import { type AppLocale } from "../../lib/product-app-copy.js";
import styles from "./app-v2.module.css";

export default function DiagnosticsNotice({ locale }: Readonly<{ locale: AppLocale }>) {
  const [title, body, privacy] = diagnosticsNoticeCopy[locale];
  return (
    <aside className={styles.betaNotice} lang={locale} aria-label={title}>
      <p className={styles.noticeText}>{body} <a href={"/privacy?lang=" + locale}>{privacy}</a></p>
    </aside>
  );
}
