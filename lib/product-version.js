/* global __TACHO_BUILD_SHA__ */
// Shared release manifest for app, landing, admin and public verification.
// A production update must bump the version and record its changes in README.
export const TACHOCOMMAND_VERSIONS = Object.freeze({
  releaseDate: "2026-12-26",
  product: "2026.12.26-beta.1",
  site: "2026.12.26-beta.1",
  app: "2026.12.26-beta.1",
  cardEngine: "parser-native-history-2026.12.26",
  transport: "golden-0.32c",
});

export function getTachoCommandBuildSha() {
  return typeof __TACHO_BUILD_SHA__ === "string" && /^[a-f0-9]{7,40}$/i.test(__TACHO_BUILD_SHA__)
    ? __TACHO_BUILD_SHA__ : "development";
}

export function formatTachoCommandVersionBadge() {
  return "App " + TACHOCOMMAND_VERSIONS.app + " · Build " + getTachoCommandBuildSha();
}

export function formatTachoCommandVersionLine() {
  return [
    "Updated " + TACHOCOMMAND_VERSIONS.releaseDate,
    "Build " + getTachoCommandBuildSha(),
    "Site " + TACHOCOMMAND_VERSIONS.site,
    "App " + TACHOCOMMAND_VERSIONS.app,
    "Card " + TACHOCOMMAND_VERSIONS.cardEngine,
    "Transport " + TACHOCOMMAND_VERSIONS.transport,
  ].join(" · ");
}
