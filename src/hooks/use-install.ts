"use client";

import { useSyncExternalStore } from "react";

// "Install the app" (PWA). Chromium browsers (Chrome, Edge, Opera, Samsung) fire
// `beforeinstallprompt` once the page is installable; we keep the event and show our own button.
// Safari (iPhone/iPad, macOS) and Firefox never fire it — there we explain the browser's own way.
// A module-level store (no Zustand store — project rule: only the two app stores).

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallState =
  | { kind: "installed" } // running as the installed app
  | { kind: "available" } // our button can open the browser's install dialog
  | { kind: "ios" } // Safari on iPhone/iPad: Share → Add to Home Screen
  | { kind: "safari-mac" } // Safari on macOS: File → Add to Dock
  | { kind: "unsupported" }; // e.g. Firefox desktop, or not installable yet

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // The inline script in [locale]/layout.tsx catches the event before this module loads.
  const w = window as Window & { __fkInstallPrompt?: InstallPromptEvent };
  const take = () => {
    if (w.__fkInstallPrompt) {
      deferred = w.__fkInstallPrompt;
      emit();
    }
  };
  take();
  window.addEventListener("fk-installprompt", take);
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our button instead of the browser's mini-infobar
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

function standalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

let cached: InstallState = { kind: "unsupported" };
function snapshot(): InstallState {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safariMac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  const kind: InstallState["kind"] =
    installed || standalone() ? "installed" : deferred ? "available" : ios ? "ios" : safariMac ? "safari-mac" : "unsupported";
  if (cached.kind !== kind) cached = { kind };
  return cached;
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function useInstall() {
  const state = useSyncExternalStore(subscribe, snapshot, () => cached);
  const install = async (): Promise<boolean> => {
    if (!deferred) return false;
    const event = deferred;
    deferred = null; // the event can be used only once
    (window as Window & { __fkInstallPrompt?: InstallPromptEvent }).__fkInstallPrompt = undefined;
    await event.prompt();
    const { outcome } = await event.userChoice;
    emit();
    return outcome === "accepted";
  };
  return { state, install };
}
