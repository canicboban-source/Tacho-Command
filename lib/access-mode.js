/* global __TACHO_ACCESS_MODE__ */
// Fixed at build time, so an offline app or a failed request can never change it.
// "open_beta": everything is free, no cookie and no access request (production today).
// "preview": 3-day trial and a test purchase that charges nothing, for the isolated test address.
export const ACCESS_MODE = typeof __TACHO_ACCESS_MODE__ === "string" && __TACHO_ACCESS_MODE__ === "preview"
  ? "preview" : "open_beta";
