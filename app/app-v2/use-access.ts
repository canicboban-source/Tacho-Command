"use client";
import { useCallback, useEffect, useState } from "react";
import { ACCESS_MODE } from "../../lib/access-mode.js";
import { type Access, readCachedAccess, TRIAL_SECONDS, writeCachedAccess } from "../../lib/access-rules.js";

export type AccessAction = "start" | "test_buy" | "test_expire" | "test_reset";

// A weak signal in a parking area must not leave the driver waiting without an answer.
const TIMEOUT_MS = 10000;

async function request(action?: AccessAction): Promise<Access> {
  const response = await fetch("/api/access", action
    ? { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }), signal: AbortSignal.timeout(TIMEOUT_MS) }
    : { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error("access_unavailable");
  return await response.json() as Access;
}

/** In the open beta this stays a constant: no request, no cookie, nothing stored. */
export function useAccess() {
  const [access, setAccess] = useState<Access>({ status: ACCESS_MODE === "open_beta" ? "open_beta" : "loading" });
  const accept = useCallback((next: Access) => { writeCachedAccess(next); setAccess(next); }, []);

  const refresh = useCallback(async () => {
    if (ACCESS_MODE === "open_beta") return;
    const cached = readCachedAccess();
    // The last known state opens the app at once; the server then confirms or corrects it.
    if (cached) setAccess(cached);
    try {
      const next = await request();
      // The first read happened without internet: tell the server now.
      accept(next.status === "not_started" && cached?.pendingStart ? await request("start") : next);
    } catch { setAccess(cached ?? { status: "unavailable" }); }
  }, [accept]);

  useEffect(() => {
    queueMicrotask(() => { void refresh(); });
    const online = () => { void refresh(); };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [refresh]);

  /** Returns false when the server could not be reached. */
  const act = useCallback(async (action: AccessAction) => {
    if (ACCESS_MODE === "open_beta") return true;
    try { accept(await request(action)); return true; }
    catch {
      if (action === "start") accept({ status: "active", expiresAt: Math.floor(Date.now() / 1000) + TRIAL_SECONDS, pendingStart: true });
      return false;
    }
  }, [accept]);

  return { access, act, refresh };
}
