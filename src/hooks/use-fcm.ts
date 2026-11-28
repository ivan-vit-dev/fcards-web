"use client";

import { useEffect, useRef } from "react";
import { removeDeviceToken, saveDeviceToken } from "@/lib/firebaseServices";
import { createElement } from "react";
import toast from "react-hot-toast";
import { Bell } from "lucide-react";

// Web push via Firebase Cloud Messaging. Each device registers its own token in
// users/{uid}/fcmTokens/{token}; the token of this browser is remembered in localStorage so it
// can be refreshed or removed. Cloud Functions (functions/src/notify.ts) send the pushes.

const TOKEN_KEY = "fk-fcm-token";

export type PushState = "unsupported" | "default" | "granted" | "denied";

export function pushState(): PushState {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return "unsupported";
  }
  return Notification.permission as PushState;
}

function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // private mode — the token just won't be remembered
  }
}

let foregroundWired = false;

/** Registers the service worker, gets this device's token and saves it. Returns the token. */
async function registerDevice(uid: string): Promise<string | null> {
  const swReg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const { getMessaging, getToken, onMessage } = await import("firebase/messaging");
  const { getApp } = await import("firebase/app");
  const messaging = getMessaging(getApp());

  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: swReg,
  });
  if (!token) return null;

  const previous = storedToken();
  if (previous && previous !== token) await removeDeviceToken(uid, previous).catch(() => {});
  await saveDeviceToken(uid, token);
  storeToken(token);

  // While the app is open the browser shows no system notification — show a toast instead.
  if (!foregroundWired) {
    foregroundWired = true;
    onMessage(messaging, (payload) => {
      const { title, body } = payload.notification ?? {};
      toast(body ? `${title ?? ""}\n${body}` : title ?? "Nová notifikace", { icon: createElement(Bell, { className: "h-4 w-4 text-primary" }), duration: 6000 });
      window.dispatchEvent(new Event("fk-notification"));
    });
  }
  return token;
}

/** Asks for permission (if needed) and turns push on for this device. */
export async function enablePush(uid: string): Promise<PushState> {
  const state = pushState();
  if (state === "unsupported") return state;
  const result = state === "granted" ? "granted" : await Notification.requestPermission();
  if (result !== "granted") return result as PushState;
  try {
    const token = await registerDevice(uid);
    if (!token) throw new Error("no token");
  } catch (err) {
    console.warn("[FCM] enable failed:", err instanceof Error ? err.message : err);
    toast.error("Notifikace se nepodařilo zapnout. Zkuste to v jiném prohlížeči.");
  }
  return "granted";
}

/** Stops pushes to this device (the browser permission itself can only be changed by the user). */
export async function disablePush(uid: string): Promise<void> {
  const token = storedToken();
  if (token) await removeDeviceToken(uid, token).catch(() => {});
  storeToken(null);
  try {
    const { getMessaging, deleteToken } = await import("firebase/messaging");
    const { getApp } = await import("firebase/app");
    await deleteToken(getMessaging(getApp()));
  } catch {
    // nothing registered
  }
}

export const isPushOnHere = () => pushState() === "granted" && !!storedToken();

/** On sign-in: refresh this device's token if the user turned push on here before. */
export function useFCM(uid: string | null) {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || done.current === uid) return;
    done.current = uid;
    if (isPushOnHere()) {
      registerDevice(uid).catch((err) => console.warn("[FCM] refresh failed:", err instanceof Error ? err.message : err));
    }
  }, [uid]);
}
