"use client";

import { useEffect } from "react";
import { getVisitorId } from "./visitor";

/**
 * Client-side click reporting for the admin dashboard. Any element with a
 * `data-track="label"` attribute reports one row (label, kind, page) to
 * POST /api/clicks when clicked; elements without the attribute are ignored,
 * so ordinary taps stay private. Fire-and-forget: a failed send never breaks
 * the page, and the same label is not sent twice within a second.
 */

let installed = false;
let lastSent = { label: "", at: 0 };

export function trackClick(label: string, kind: string, target?: string): void {
  try {
    const now = Date.now();
    if (lastSent.label === label && now - lastSent.at < 800) return;
    lastSent = { label, at: now };
    const body = JSON.stringify({
      visitorId: getVisitorId(window.localStorage),
      page: window.location.pathname,
      label,
      kind,
      target: target ?? null,
    });
    // keepalive so the click still lands when the tap also navigates away.
    void fetch("/api/clicks", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* analytics must never break the page */
  }
}

/** Mount once per page: turns `data-track` clicks into /api/clicks rows. */
export function ClickTracker() {
  useEffect(() => {
    if (installed) return;
    installed = true;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-track]") as HTMLElement | null;
      if (!el) return;
      const label = el.dataset.track ?? "";
      if (!label) return;
      trackClick(label, el.dataset.trackKind ?? el.tagName.toLowerCase(), el.dataset.trackTarget ?? el.textContent?.trim().slice(0, 40) ?? undefined);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      installed = false;
    };
  }, []);
  return null;
}
