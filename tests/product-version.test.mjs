import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  TACHOCOMMAND_VERSIONS,
  formatTachoCommandVersionBadge,
  formatTachoCommandVersionLine,
  getTachoCommandBuildSha,
} from "../lib/product-version.js";

const read = async path => readFile(new URL(path, import.meta.url), "utf8");
const fieldClient = await read("../app/field-test/read-only-field-test-client.tsx");
const landing = await read("../app/landing-page.tsx");
const app = await read("../app/app/field-proven-premium-ui.tsx");
const admin = await read("../app/admin/admin-dashboard.tsx");
const versionAPI = await read("../app/api/version/route.ts");
const readme = await read("../README.md");
const workflow = await read("../.github/workflows/cloudflare-production-deploy.yml");
const packageJson = JSON.parse(await read("../package.json"));
const packageLock = JSON.parse(await read("../package-lock.json"));

test("shared release identity is dated and transport label stays locked", () => {
  const versions = TACHOCOMMAND_VERSIONS;
  const match = /^(\d{4})\.(\d{2})\.(\d{2})-beta\.(\d+)$/.exec(versions.app);
  assert.ok(match);
  assert.equal(versions.releaseDate,[match[1],match[2],match[3]].join("-"));
  assert.equal(versions.site, versions.app);
  assert.equal(versions.product, versions.app);
  assert.equal(versions.cardEngine,"parser-native-history-2026.12.26");
  assert.equal(versions.transport,"golden-0.32c");
  assert.equal(packageJson.version,versions.app);
  assert.equal(packageLock.version,versions.app);
  assert.equal(packageLock.packages[""].version,versions.app);
});

test("app, landing, admin and public endpoint all use the same release manifest", () => {
  assert.ok(fieldClient.includes("formatTachoCommandVersionLine"));
  assert.ok(fieldClient.includes("TACHOCOMMAND_VERSIONS.app"));
  assert.ok(landing.includes("formatTachoCommandVersionLine"));
  assert.ok(app.includes("formatTachoCommandVersionBadge()"));
  assert.ok(app.includes("styles.visibleVersion"));
  assert.ok(admin.includes("formatTachoCommandVersionBadge()"));
  assert.ok(versionAPI.includes("TACHOCOMMAND_VERSIONS"));
  assert.ok(versionAPI.includes("getTachoCommandBuildSha"));
  const line = formatTachoCommandVersionLine();
  for(const entry of ["Updated 2026-12-26","Site 2026.12.26-beta.1","App 2026.12.26-beta.1",
    "Card parser-native-history-2026.12.26","Transport golden-0.32c","Build "+getTachoCommandBuildSha()]){
    assert.ok(line.includes(entry), entry);
  }
  assert.ok(formatTachoCommandVersionBadge().includes("App 2026.12.26-beta.1"));
});

test("production workflow requires matching package and recorded release increase", async () => {
  assert.ok(readme.includes("| "+TACHOCOMMAND_VERSIONS.app+" | "+TACHOCOMMAND_VERSIONS.releaseDate+" |"));
  assert.ok(workflow.includes("node scripts/require-release-bump.mjs"));
  const gate = await read("../scripts/require-release-bump.mjs");
  assert.ok(gate.includes("Production requires a higher dated app version"));
  assert.ok(gate.includes("Package and lockfile version must match product version"));
});

test("version manifest is descriptive only and does not change BLE transport implementation", async () => {
  const source = await read("../lib/product-version.js");
  for(const forbidden of ["navigator.bluetooth","requestDevice","queueGattWrite","TREP","writeValue"]){
    assert.equal(source.includes(forbidden),false);
  }
});
