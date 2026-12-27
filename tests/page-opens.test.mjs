import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { describeCountries } from "../lib/admin-attempt-insight.js";
import { countPageOpen, PAGE_OPENS_SQL, pageOpenFor, pageOpensWindow, summarizePageOpens } from "../lib/page-opens.js";

const read = (path) => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
const ok = { status: 200 };
// D1 binds ?1, ?2 by number; node:sqlite in Node 22.13 binds only plain ? by position. Each number is used once, in order.
const positional = (sql) => sql.replace(/\?\d/g, "?");
const open = (url, { headers = {}, method = "GET", cf = { country: "DE", city: "Berlin", latitude: "52.5" } } = {}) => ({
  url, method, cf, headers: new Headers({ "sec-fetch-mode": "navigate", ...headers }) });
const site = "https://tachocommand.com";

test("only an opened home page or app counts, with nothing more precise than Cloudflare's country", () => {
  assert.deepEqual(pageOpenFor(open(site + "/app?lang=sr", { headers: { "cf-ipcountry": "US", "x-tachocommand-country": "US" } }), ok), { surface: "app", country: "DE" });
  for (const path of ["/", "/sr", "/hu/"]) assert.equal(pageOpenFor(open(site + path), ok).surface, "landing", path);
  for (const cf of [undefined, {}, { country: "XX" }, { country: "T1" }, { country: "Berlin" }]) assert.equal(pageOpenFor({ ...open(site + "/"), cf }, ok).country, "");
  for (const path of ["/privacy", "/admin", "/api/version", "/app/other", "/sw.js"]) assert.equal(pageOpenFor(open(site + path), ok), null, path);
  assert.equal(pageOpenFor(open(site + "/app", { headers: { "sec-fetch-mode": "cors" } }), ok), null, "scripts and offline storage");
  assert.equal(pageOpenFor(open(site + "/app", { headers: { "sec-purpose": "prefetch;prerender" } }), ok), null);
  assert.equal(pageOpenFor(open(site + "/app", { method: "HEAD" }), ok), null);
  assert.equal(pageOpenFor(open(site + "/app"), { status: 500 }), null);
  assert.equal(pageOpenFor(open("https://admin.tachocommand.com/app"), ok), null);
});

test("opens are stored as totals and older visits stay in the panel until they expire", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(read("drizzle/0009_page_open_counts.sql"));
  sqlite.exec("CREATE TABLE product_analytics_events (event TEXT, country TEXT, created_at INTEGER)");
  const db = { prepare: (sql) => ({ bind: (...values) => ({ run: async () => sqlite.prepare(positional(sql)).run(...values) }) }) };
  const now = Date.UTC(2026, 11, 28, 10);
  for (const [country, surface] of [["DE", "app"], ["DE", "app"], ["DE", "landing"], ["UA", "landing"], ["", "landing"]]) await countPageOpen(db, { country, surface }, now);
  await countPageOpen(db, { country: "US", surface: "app" }, now - 10 * 86_400_000);
  await countPageOpen(db, null, now);
  await countPageOpen({ prepare() { throw new Error("offline"); } }, { country: "DE", surface: "app" }, now);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS rows FROM page_open_counts").get().rows, 5);
  const old = sqlite.prepare("INSERT INTO product_analytics_events VALUES (?, ?, ?)");
  old.run("app_open", null, now / 1000 - 86_400); old.run("open_app_click", "DE", now / 1000 - 86_400); old.run("app_open", "DE", now / 1000 - 20 * 86_400);

  assert.deepEqual(pageOpensWindow(1, now), ["2026-12-28", Date.UTC(2026, 11, 28) / 1000]);
  const opens = summarizePageOpens(sqlite.prepare(positional(PAGE_OPENS_SQL)).all(...pageOpensWindow(7, now)));
  assert.deepEqual([opens.landing, opens.app], [3, 3]);
  assert.deepEqual(opens.daily, [{ day: "2026-12-27", landing: 0, app: 1 }, { day: "2026-12-28", landing: 3, app: 2 }]);
  const countries = describeCountries(opens.countries);
  assert.deepEqual([countries.eu, countries.outsideEu, countries.unknown], [3, 1, 2]); assert.equal(countries.rows[0].name, "Nemačka");
  assert.deepEqual(summarizePageOpens([]), { landing: 0, app: 0, daily: [], countries: [] });
  sqlite.close();
});

test("the page itself no longer sends or stores anything to be counted", () => {
  assert.equal(fs.existsSync(new URL("../app/api/product-analytics/route.ts", import.meta.url)), false);
  for (const path of ["app/layout.tsx", "app/landing-page.tsx", "app/trial-launcher.tsx", "app/app-v2/app-v2-client.tsx"]) {
    assert.doesNotMatch(read(path), /product-analytics|sessionStorage|sendBeacon/i, path);
  }
  // A full page load, so the server sees that the app was opened from the home page.
  const landing = read("app/landing-page.tsx");
  assert.match(landing, /<a href="\/app"/); assert.doesNotMatch(landing, /<Link[^>]*href="\/app"/); assert.equal(landing.match(/<OpenAppLink/g).length, 3);
});
