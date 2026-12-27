// Country only. The IP address, city and coordinates that Cloudflare also knows are never read here.
const HEADER = "x-tachocommand-country";
const normalize = (value) =>
  typeof value === "string" && /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : null;

/** Replaces any value sent by the visitor with the one determined by Cloudflare. */
export function withRequestCountry(request) {
  const headers = new Headers(request.headers);
  headers.delete(HEADER);
  const country = normalize(request.cf?.country);
  if (country) headers.set(HEADER, country);
  return new Request(request, { headers });
}

export function readRequestCountry(request) {
  return normalize(request.headers.get(HEADER));
}
