// Roles: team invites for parents, club invites for coaches, guardians and their consent.
//
// Ownership stays with the coach: players live in users/{coachId}/players, cards belong to the
// coach. A parent joins a team through its invite code and links to their child; the link is
// stored on the player (guardianIds) and copied onto the player's cards, so Firestore rules can
// let parents read them. While a player has guardians, nothing about them can be published
// without a guardian's consent (rules check player.publicConsent).
//
// Everything that writes links goes through these functions — rules deny clients the fields.

import "./options"; // first: region for the functions below
import * as admin from "firebase-admin";
import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { randomInt } from "node:crypto";
import { notifyUser } from "./notify";

const db = () => admin.firestore();
import { FieldValue } from "firebase-admin/firestore";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
const CODE_LENGTH = 8;

function requireAuth(request: CallableRequest): string {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Authentication required.");
  return request.auth.uid;
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || !value) throw new HttpsError("invalid-argument", `${name} is required.`);
  return value;
}

function normalizeCode(value: unknown): string {
  return requireString(value, "code").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function newCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

async function displayNameOf(uid: string): Promise<string> {
  const user = (await db().doc(`users/${uid}`).get()).data();
  return (user?.displayName as string) || (user?.email as string) || "Rodič";
}

/** Commits updates in batches of 400 (Firestore allows 500 writes per batch). */
async function batchUpdate(refs: admin.firestore.DocumentReference[], data: admin.firestore.UpdateData<admin.firestore.DocumentData>) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db().batch();
    for (const ref of refs.slice(i, i + 400)) batch.update(ref, data);
    await batch.commit();
  }
}

async function playerCards(ownerId: string, playerId: string) {
  const snap = await db().collection("cards").where("userId", "==", ownerId).where("playerId", "==", playerId).get();
  return snap.docs.map((d) => d.ref);
}

// ─── Invite codes ───────────────────────────────────────────────────────────
// invites/{code} = { kind, id, createdBy } — the code is the document id, so joining needs no
// query rights. Teams and clubs mirror their current code (inviteCode) for the owner's UI.

/** Creates (or replaces) or revokes the invite code of a team (its coach) or club (its owner). */
export const manageInvite = onCall(async (request) => {
  const uid = requireAuth(request);
  const kind = request.data?.kind === "club" ? "club" : "team";
  const id = requireString(request.data?.id, "id");
  const revoke = request.data?.action === "revoke";

  const ref = db().doc(`${kind === "team" ? "teams" : "clubs"}/${id}`);
  const snap = await ref.get();
  const owner = kind === "team" ? snap.get("coachId") : snap.get("ownerId");
  if (!snap.exists || owner !== uid) throw new HttpsError("permission-denied", "Not your team/club.");

  const old = snap.get("inviteCode") as string | undefined;
  if (old) await db().doc(`invites/${old}`).delete();
  if (revoke) {
    await ref.update({ inviteCode: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    return { code: null };
  }

  let code = newCode();
  while ((await db().doc(`invites/${code}`).get()).exists) code = newCode();
  await db().doc(`invites/${code}`).set({ kind, id, createdBy: uid, createdAt: FieldValue.serverTimestamp() });
  await ref.update({ inviteCode: code, updatedAt: FieldValue.serverTimestamp() });
  return { code };
});

async function resolveInvite(code: string) {
  const invite = await db().doc(`invites/${code}`).get();
  if (!invite.exists) throw new HttpsError("not-found", "Invite not found.");
  const kind = invite.get("kind") as "team" | "club";
  const id = invite.get("id") as string;
  const target = await db().doc(`${kind === "team" ? "teams" : "clubs"}/${id}`).get();
  // A replaced/revoked code leaves no doc behind, but double-check against the mirror.
  if (!target.exists || target.get("inviteCode") !== code) throw new HttpsError("not-found", "Invite not found.");
  return { kind, id, target };
}

async function teamRoster(team: admin.firestore.DocumentSnapshot) {
  const coachId = team.get("coachId") as string;
  const players = await db().collection(`users/${coachId}/players`).where("teamId", "==", team.id).get();
  return players.docs;
}

/** What a code points to. For a team it lists the roster so a parent can pick their child. */
export const getInvite = onCall(async (request) => {
  const uid = requireAuth(request);
  const { kind, id, target } = await resolveInvite(normalizeCode(request.data?.code));
  const base = {
    kind,
    id,
    name: target.get("name") as string,
    logoURL: (target.get("logoURL") as string | undefined) ?? undefined,
  };
  if (kind === "club") return base;
  const roster = (await teamRoster(target))
    .map((p) => ({
      ownerId: target.get("coachId") as string,
      playerId: p.id,
      displayName: p.get("displayName") as string,
      position: p.get("position") as string,
      jerseyNumber: (p.get("jerseyNumber") as number | undefined) ?? undefined,
      linked: ((p.get("guardianIds") as string[] | undefined) ?? []).includes(uid),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "cs"));
  return { ...base, season: target.get("season") as string, roster };
});

/**
 * Team code + playerId → the caller becomes the player's guardian (parent).
 * Club code → the caller (a coach) joins the club.
 */
export const acceptInvite = onCall(async (request) => {
  const uid = requireAuth(request);
  const { kind, id, target } = await resolveInvite(normalizeCode(request.data?.code));
  const name = await displayNameOf(uid);

  if (kind === "club") {
    if (target.get("ownerId") === uid) return { kind, id };
    await target.ref.update({
      memberIds: FieldValue.arrayUnion(uid),
      [`memberNames.${uid}`]: name,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await db().doc(`users/${uid}`).update({ clubId: id, updatedAt: FieldValue.serverTimestamp() });
    await notifyUser(target.get("ownerId") as string, {
      type: "clubJoined",
      title: "Nový trenér v klubu",
      body: `${name} se připojil(a) ke klubu ${target.get("name")}.`,
      path: "/settings/club",
    });
    return { kind, id };
  }

  const coachId = target.get("coachId") as string;
  const playerId = requireString(request.data?.playerId, "playerId");
  if (coachId === uid) throw new HttpsError("failed-precondition", "The coach can't be a guardian of their own roster.");
  const playerRef = db().doc(`users/${coachId}/players/${playerId}`);
  const player = await playerRef.get();
  if (!player.exists || player.get("teamId") !== id) throw new HttpsError("not-found", "Player is not on this team.");

  await playerRef.update({
    guardianIds: FieldValue.arrayUnion(uid),
    [`guardianNames.${uid}`]: name,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await target.ref.update({ memberIds: FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp() });
  await batchUpdate(await playerCards(coachId, playerId), { guardianIds: FieldValue.arrayUnion(uid) });
  await notifyUser(coachId, {
    type: "guardianJoined",
    title: "Rodič se připojil",
    body: `${name} se připojil(a) k hráči ${player.get("displayName")} v týmu ${target.get("name")}.`,
    path: `/teams/${id}`,
  });
  return { kind, id, ownerId: coachId, playerId };
});

/** Unlinks a guardian: the player's owner (coach) removes a parent, or a parent leaves. */
export const removeGuardian = onCall(async (request) => {
  const uid = requireAuth(request);
  const ownerId = requireString(request.data?.ownerId, "ownerId");
  const playerId = requireString(request.data?.playerId, "playerId");
  const guardianId = typeof request.data?.guardianId === "string" ? request.data.guardianId : uid;
  if (uid !== ownerId && uid !== guardianId) throw new HttpsError("permission-denied", "Not allowed.");

  const playerRef = db().doc(`users/${ownerId}/players/${playerId}`);
  const player = await playerRef.get();
  if (!player.exists) throw new HttpsError("not-found", "Player not found.");

  const remaining = ((player.get("guardianIds") as string[] | undefined) ?? []).filter((g) => g !== guardianId);
  const consentBy = player.get("publicConsent.by") as string | undefined;
  await playerRef.update({
    guardianIds: FieldValue.arrayRemove(guardianId),
    [`guardianNames.${guardianId}`]: FieldValue.delete(),
    // Consent given by the departing parent leaves with them.
    ...(consentBy === guardianId ? { publicConsent: FieldValue.delete() } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batchUpdate(await playerCards(ownerId, playerId), { guardianIds: FieldValue.arrayRemove(guardianId) });

  // Drop the team membership once the parent has no other child on that team.
  const teamId = player.get("teamId") as string | undefined;
  if (teamId) {
    const others = (await teamRoster(await db().doc(`teams/${teamId}`).get())).some(
      (p) => p.id !== playerId && ((p.get("guardianIds") as string[] | undefined) ?? []).includes(guardianId)
    );
    if (!others) await db().doc(`teams/${teamId}`).update({ memberIds: FieldValue.arrayRemove(guardianId) });
  }
  return { remaining: remaining.length };
});

/**
 * A guardian allows or withdraws publishing their child. Withdrawing also hides the player's
 * public profile and every public card straight away.
 */
export const setPublicConsent = onCall(async (request) => {
  const uid = requireAuth(request);
  const ownerId = requireString(request.data?.ownerId, "ownerId");
  const playerId = requireString(request.data?.playerId, "playerId");
  const allow = request.data?.allow === true;

  const playerRef = db().doc(`users/${ownerId}/players/${playerId}`);
  const player = await playerRef.get();
  if (!player.exists || !((player.get("guardianIds") as string[] | undefined) ?? []).includes(uid)) {
    throw new HttpsError("permission-denied", "Only the player's parent can decide this.");
  }

  const parentName = await displayNameOf(uid);
  const playerName = player.get("displayName") as string;
  const teamPath = player.get("teamId") ? `/teams/${player.get("teamId")}` : `/players/${playerId}`;
  if (allow) {
    await playerRef.update({
      publicConsent: { by: uid, name: parentName, at: FieldValue.serverTimestamp() },
      updatedAt: FieldValue.serverTimestamp(),
    });
    await notifyUser(ownerId, {
      type: "consentChanged",
      title: "Souhlas se zveřejněním",
      body: `${parentName} povolil(a) zveřejnění kartiček hráče ${playerName}.`,
      path: teamPath,
    });
    return { allowed: true };
  }
  await playerRef.update({ publicConsent: FieldValue.delete(), isPublic: false, updatedAt: FieldValue.serverTimestamp() });
  const publicCards = (
    await db().collection("cards").where("userId", "==", ownerId).where("playerId", "==", playerId).where("isPublic", "==", true).get()
  ).docs.map((d) => d.ref);
  await batchUpdate(publicCards, { isPublic: false, updatedAt: FieldValue.serverTimestamp() });
  await notifyUser(ownerId, {
    type: "consentChanged",
    title: "Souhlas se zveřejněním odvolán",
    body: `${parentName} odvolal(a) souhlas u hráče ${playerName}. Jeho veřejné kartičky jsou teď skryté.`,
    path: teamPath,
  });
  return { allowed: false, hidden: publicCards.length };
});

/** Account deletion: unlink the user everywhere they are a guardian. */
export async function removeGuardianEverywhere(uid: string): Promise<void> {
  const players = await db().collectionGroup("players").where("guardianIds", "array-contains", uid).get();
  for (const p of players.docs) {
    const consentBy = p.get("publicConsent.by") as string | undefined;
    await p.ref.update({
      guardianIds: FieldValue.arrayRemove(uid),
      [`guardianNames.${uid}`]: FieldValue.delete(),
      ...(consentBy === uid ? { publicConsent: FieldValue.delete() } : {}),
    });
  }
  const cards = await db().collection("cards").where("guardianIds", "array-contains", uid).get();
  await batchUpdate(cards.docs.map((d) => d.ref), { guardianIds: FieldValue.arrayRemove(uid) });
}
