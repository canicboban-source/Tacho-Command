import { ACCESS_MODE } from "../../../lib/access-mode.js";
import { handleAccessRequest } from "../../../lib/access-server.js";
import { readLimitedJson, requestRateAllowed } from "../../../lib/request-guards";

async function handle(request: Request) {
  const { env } = await import("cloudflare:workers");
  return handleAccessRequest(request, {
    mode: ACCESS_MODE,
    secret: (env as unknown as { ACCESS_SIGNING_SECRET?: string }).ACCESS_SIGNING_SECRET?.trim(),
    now: Math.floor(Date.now() / 1000),
    readAction: async () => {
      try { return (await readLimitedJson(request, 256) as { action?: unknown } | null)?.action; }
      catch { return null; }
    },
  });
}

export const GET = handle;
export async function POST(request: Request) {
  if (!(await requestRateAllowed(request, 30))) return Response.json({ error: "rate_limited" }, { status: 429, headers: { "cache-control": "no-store" } });
  return handle(request);
}
