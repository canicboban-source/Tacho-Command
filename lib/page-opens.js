// The server counts page opens by itself. The page sends nothing for this and the phone stores nothing:
// one number per UTC day, country and part of the site. No visit ID, IP address, city, browser or referrer.
export const PAGE_OPEN_RETENTION_DAYS = 90;

const surfaceForPath = (pathname) => {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (path === "/" || /^\/(?:sr|en|de|ru|bg|ro|hu)$/.test(path)) return "landing";
  return path === "/app" ? "app" : null;
};
const knownCountry = (value) => typeof value === "string" && /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : "";

/** Only a page the visitor really opened counts: no scripts, preloads or other files. */
export function pageOpenFor(request, response) {
  if (request.method !== "GET" || response?.status !== 200) return null;
  if (request.headers.get("sec-fetch-mode") !== "navigate") return null;
  if (/prefetch|prerender/i.test(request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "")) return null;
  const url = new URL(request.url);
  const surface = url.hostname === "tachocommand.com" ? surfaceForPath(url.pathname) : null;
  // Cloudflare determines the country; a value sent by the visitor is never read.
  return surface ? { surface, country: knownCountry(request.cf?.country) } : null;
}

/** Counting must never delay or break a page. */
export async function countPageOpen(db, open, nowMs = Date.now()) {
  if (!db || !open) return;
  try {
    await db.prepare(
      "INSERT INTO page_open_counts (day, country, surface, opens) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, country, surface) DO UPDATE SET opens = opens + 1",
    ).bind(new Date(nowMs).toISOString().slice(0, 10), open.country, open.surface).run();
  } catch {}
}

/** Counts from before the change come from the old event table until they expire. ?1: first UTC day, ?2: its start. */
export const PAGE_OPENS_SQL = `SELECT day, country, surface, SUM(opens) AS opens FROM (
  SELECT day, country, surface, opens FROM page_open_counts WHERE day >= ?1
  UNION ALL
  SELECT strftime('%Y-%m-%d', created_at, 'unixepoch') AS day, COALESCE(country, '') AS country,
    CASE event WHEN 'app_open' THEN 'app' ELSE 'landing' END AS surface, COUNT(*) AS opens
  FROM product_analytics_events WHERE created_at >= ?2 AND event IN ('landing_view', 'app_open') GROUP BY 1, 2, 3
) GROUP BY day, country, surface ORDER BY day`;

export function pageOpensWindow(windowDays, nowMs = Date.now()) {
  const today = Math.floor(nowMs / 86_400_000);
  const start = (today - windowDays + 1) * 86_400;
  return [new Date(start * 1000).toISOString().slice(0, 10), start];
}

const add = (map, key, row, opens) => {
  const entry = map.get(key) ?? { landing: 0, app: 0 };
  entry[row.surface === "app" ? "app" : "landing"] += opens;
  map.set(key, entry);
};
export function summarizePageOpens(rows) {
  const total = new Map(), days = new Map(), countries = new Map();
  for (const row of rows) {
    const opens = Number(row.opens) || 0;
    add(total, "all", row, opens); add(days, row.day, row, opens); add(countries, row.country || null, row, opens);
  }
  return {
    ...(total.get("all") ?? { landing: 0, app: 0 }),
    daily: [...days].map(([day, value]) => ({ day, ...value })),
    countries: [...countries].map(([country, value]) => ({ country, ...value })),
  };
}
