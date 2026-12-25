import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { TACHOCOMMAND_VERSIONS } from "../lib/product-version.js";

// Production guard: prevent new deployments with unchanged/missing release labels.
// Re-running the same reviewed commit SHA still passes (its parent is unchanged).
const sha = process.env.RELEASE_SHA || "HEAD";
if (sha !== "HEAD" && !/^[0-9a-f]{40}$/i.test(sha)) {
  throw new Error("Release SHA must be a complete Git commit ID");
}
const previousManifest = execFileSync("git", ["show", sha + "^:lib/product-version.js"], {encoding:"utf8"});
const previous = /^\s*app:\s*"([^"]+)"/m.exec(previousManifest)?.[1];
const current = TACHOCOMMAND_VERSIONS.app;
if (!previous) throw new Error("Unable to read previous app version");
const pattern = /^(\d{4})\.(\d{2})\.(\d{2})-beta\.(\d+)$/;
const older = pattern.exec(previous), newer = pattern.exec(current);
if (!newer) throw new Error("Current app version is malformed: " + current);
if (!older) throw new Error("Previous app version is malformed: " + previous);
const dateKey = m => Number(m[1] + m[2] + m[3]);
if (dateKey(newer) < dateKey(older) || (dateKey(newer) === dateKey(older) && Number(newer[4]) <= Number(older[4]))) {
  throw new Error("Production requires a higher dated app version: " + previous + " -> " + current);
}
const pkg = JSON.parse(readFileSync("package.json","utf8"));
const lock = JSON.parse(readFileSync("package-lock.json","utf8"));
if (pkg.version !== current || lock.version !== current || lock.packages?.[""]?.version !== current) {
  throw new Error("Package and lockfile version must match product version");
}
const readme = readFileSync("README.md","utf8");
const date = TACHOCOMMAND_VERSIONS.releaseDate;
if (!readme.includes("| " + current + " | " + date + " |")) {
  throw new Error("Version missing from dated README release history");
}
if (TACHOCOMMAND_VERSIONS.transport !== "golden-0.32c") {
  throw new Error("Locked transport metadata changed");
}
console.log("Release identity PASS:", previous, "->", current);
