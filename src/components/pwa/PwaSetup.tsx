"use client";

import { useEffect } from "react";
import "@/hooks/use-install"; // starts listening for the browser's install prompt as early as possible

/**
 * Registers the service worker (offline page, static-asset cache, background push) on every
 * page load — in production only: in development a caching worker serves stale chunks.
 */
export function PwaSetup() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () =>
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => console.warn("[PWA] service worker:", err instanceof Error ? err.message : err));
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
