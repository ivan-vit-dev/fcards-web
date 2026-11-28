// Notifications: an in-app inbox (users/{uid}/notifications) plus web push (FCM) to every
// device the user enabled (users/{uid}/fcmTokens/{token}). The inbox always gets the message;
// push only for types the user hasn't switched off (users/{uid}.notificationPrefs).
// Failures never break the action that triggered them — callers just await notifyUser().

import "./options"; // first: region for the functions below
import * as admin from "firebase-admin";
import { onCall, HttpsError } from "firebase-functions/v2/https";

const db = () => admin.firestore();
import { FieldValue } from "firebase-admin/firestore";

/** Keep in sync with NotificationType in src/types/index.ts. */
export type NotificationType =
  | "childCard" // a coach made a card for the user's child
  | "guardianJoined" // a parent linked to a player on the user's team
  | "consentChanged" // a parent allowed / withdrew publishing
  | "clubJoined" // a coach joined the user's club
  | "aiDone" // an AI Studio job finished
  | "moderation" // the user's content was hidden after reports
  | "test";

interface Message {
  type: NotificationType;
  title: string;
  body: string;
  /** In-app path without the locale, e.g. "/cards/abc". */
  path: string;
  /** Collapses repeats on the device (e.g. several cards in a row from one match). */
  tag?: string;
}

const APP_URL = () => process.env.APP_URL || "https://fcards-web.vercel.app";
const INBOX_KEEP = 50;

export async function notifyUser(uid: string, msg: Message): Promise<void> {
  try {
    const userRef = db().doc(`users/${uid}`);
    const inbox = userRef.collection("notifications");
    await inbox.add({ ...msg, read: false, createdAt: FieldValue.serverTimestamp() });

    // Trim the inbox to the newest INBOX_KEEP.
    const old = await inbox.orderBy("createdAt", "desc").offset(INBOX_KEEP).limit(50).get();
    if (!old.empty) {
      const batch = db().batch();
      old.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    const user = (await userRef.get()).data() ?? {};
    if (msg.type !== "test" && user.notificationPrefs?.[msg.type] === false) return;

    const tokens = (await userRef.collection("fcmTokens").get()).docs.map((d) => d.id);
    if (!tokens.length) return;

    const link = `${APP_URL()}/cs${msg.path}`;
    const res = await admin.messaging().sendEachForMulticast({
      tokens,
      notification: { title: msg.title, body: msg.body },
      webpush: {
        notification: { icon: "/icons/icon-192.png", badge: "/icons/icon-96.png", ...(msg.tag && { tag: msg.tag }) },
        fcmOptions: { link },
      },
      data: { url: link, type: msg.type },
    });

    // Drop tokens of uninstalled browsers / revoked permissions.
    const dead = res.responses
      .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? "") ? tokens[i] : null))
      .filter((t): t is string => !!t);
    await Promise.all(dead.map((t) => userRef.collection("fcmTokens").doc(t).delete()));
  } catch (err) {
    console.warn("notifyUser failed", uid, msg.type, err instanceof Error ? err.message : err);
  }
}

export async function notifyMany(uids: string[], msg: Message): Promise<void> {
  await Promise.all([...new Set(uids)].map((uid) => notifyUser(uid, msg)));
}

/** Settings → Notifikace: "Poslat zkušební notifikaci". */
export const sendTestNotification = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Authentication required.");
  const tokens = await db().collection(`users/${uid}/fcmTokens`).count().get();
  await notifyUser(uid, {
    type: "test",
    title: "Notifikace fungují ⚽",
    body: "Takhle vám dáme vědět o nových kartičkách a dalších novinkách.",
    path: "/settings/notifications",
  });
  return { devices: tokens.data().count };
});
