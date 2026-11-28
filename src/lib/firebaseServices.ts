import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  collection,
  collectionGroup,
  getDocs,
  query,
  where,
  orderBy,
  addDoc,
  serverTimestamp,
  limit,
  getCountFromServer,
  writeBatch,
  runTransaction,
  increment,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase";
import { generateSlug } from "./utils";
import { SEED_ACHIEVEMENTS, SEED_TEMPLATES } from "./seedData";
import type {
  AgeConfirmation,
  AppNotification,
  BillingInterval,
  InviteInfo,
  NotificationType,
  ContentReport,
  ReportReason,
  ReportTargetType,
  User,
  Player,
  CareerStats,
  Team,
  Match,
  PlayerMatchStats,
  Card,
  Template,
  Achievement,
  UserAchievement,
  Club,
} from "@/types";

// For edit forms: a field explicitly set to undefined (e.g. a cleared optional input) is
// deleted rather than skipped, so the old value doesn't silently survive.
function updatePayload(data: object): Record<string, unknown> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  for (const [key, value] of Object.entries(data)) {
    payload[key] = value === undefined ? deleteField() : value;
  }
  return payload;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export async function getUserDoc(uid: string): Promise<User | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as User;
}

/** Teams of a club (readable by the club owner). */
export async function getClubTeams(clubId: string): Promise<Team[]> {
  const snap = await getDocs(query(collection(db, "teams"), where("clubId", "==", clubId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Team);
}

/** Clubs the user owns or has joined as a coach — for the team's club picker. */
export async function getMyClubs(uid: string): Promise<Club[]> {
  // Independent: a failing "member of" query must not hide the clubs the user owns.
  const results = await Promise.allSettled([
    getDocs(query(collection(db, "clubs"), where("ownerId", "==", uid))),
    getDocs(query(collection(db, "clubs"), where("memberIds", "array-contains", uid))),
  ]);
  const docs = results.flatMap((r) => {
    if (r.status === "fulfilled") return r.value.docs;
    console.warn("[getMyClubs]", r.reason);
    return [];
  });
  const all = docs.map((d) => ({ id: d.id, ...d.data() }) as Club);
  return all.filter((c, i) => all.findIndex((x) => x.id === c.id) === i);
}

export async function createUserDoc(uid: string, data: Partial<User>): Promise<User> {
  const ref = doc(db, "users", uid);
  const payload = {
    uid,
    role: "player" as const,
    subscriptionTier: "free" as const,
    xp: 0,
    level: 1,
    cardsGeneratedThisMonth: 0,
    aiCreditsUsedThisMonth: 0,
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  return { id: uid, ...payload } as unknown as User;
}

export async function updateUserDoc(uid: string, data: Partial<User>): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

// ─── Consents & account (GDPR) ──────────────────────────────────────────────

export async function acceptTerms(uid: string, age: AgeConfirmation, version: string): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    "consents.termsVersion": version,
    "consents.termsAcceptedAt": serverTimestamp(),
    "consents.age": age,
    updatedAt: serverTimestamp(),
  });
}

export async function setAIConsent(uid: string, granted: boolean): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    "consents.aiPhotosAt": granted ? serverTimestamp() : deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/** Everything the account stores about the user, for the GDPR right of access. */
export async function exportMyData(uid: string): Promise<Record<string, unknown>> {
  const [user, players, cards, teams, achievements, clubs] = await Promise.all([
    getUserDoc(uid),
    getPlayers(uid),
    getCards(uid),
    getTeams(uid),
    getUserAchievements(uid),
    getClubsByOwner(uid),
  ]);
  return { exportedAt: new Date().toISOString(), user, players, cards, teams, clubs, achievements };
}

// ─── Billing (Stripe, via Cloud Functions; paid mode only) ─────────────────

/** Returns the Stripe Checkout URL for a new subscription. */
export async function createCheckoutSession(
  tier: "premium" | "team",
  interval: BillingInterval,
  locale: string
): Promise<string> {
  const { data } = await httpsCallable<object, { url: string }>(functions, "createCheckoutSession")({
    tier,
    interval,
    locale,
  });
  return data.url;
}

/** Returns the Stripe Customer Portal URL (change plan, cancel, card, invoices). */
export async function createPortalSession(locale: string): Promise<string> {
  const { data } = await httpsCallable<object, { url: string }>(functions, "createPortalSession")({ locale });
  return data.url;
}

// ─── Moderation ─────────────────────────────────────────────────────────────

export interface ReportTargetRef {
  targetType: ReportTargetType;
  targetId: string;
  ownerId: string;
}

/** Works for guests too (Cloud Function). */
export async function reportContent(target: ReportTargetRef, reason: ReportReason, note: string): Promise<void> {
  await httpsCallable(functions, "reportContent")({ ...target, reason, note });
}

/** Super admin only. */
export async function moderateContent(
  target: ReportTargetRef,
  action: "hide" | "restore" | "dismiss",
  reason?: ReportReason
): Promise<void> {
  await httpsCallable(functions, "moderateContent")({ ...target, action, reason });
}

export async function getModerationQueue(): Promise<ContentReport[]> {
  const snap = await getDocs(
    query(collection(db, "reports"), where("status", "in", ["open", "hidden"]), limit(200))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ContentReport);
}

export async function getRecentPublicCards(count = 30): Promise<Card[]> {
  const snap = await getDocs(
    query(collection(db, "cards"), where("isPublic", "==", true), orderBy("createdAt", "desc"), limit(count))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Card);
}

/** Server-side: deletes all of the user's data, files and the login itself. */
export async function deleteMyAccount(): Promise<void> {
  await httpsCallable(functions, "deleteAccount", { timeout: 9 * 60 * 1000 })();
}

// ─── Notifications ──────────────────────────────────────────────────────────

export async function getNotifications(uid: string, count = 30): Promise<AppNotification[]> {
  const snap = await getDocs(
    query(collection(db, "users", uid, "notifications"), orderBy("createdAt", "desc"), limit(count))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification);
}

export async function markNotificationsRead(uid: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const batch = writeBatch(db);
  ids.forEach((id) => batch.update(doc(db, "users", uid, "notifications", id), { read: true }));
  await batch.commit();
}

/** One doc per device; the token is the id so re-registering is idempotent. */
export async function saveDeviceToken(uid: string, token: string): Promise<void> {
  await setDoc(doc(db, "users", uid, "fcmTokens", token), {
    createdAt: serverTimestamp(),
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : "",
  });
}

export async function removeDeviceToken(uid: string, token: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "fcmTokens", token));
}

export async function setNotificationPref(uid: string, type: NotificationType, on: boolean): Promise<void> {
  await updateDoc(doc(db, "users", uid), { [`notificationPrefs.${type}`]: on, updatedAt: serverTimestamp() });
}

export async function sendTestNotification(): Promise<{ devices: number }> {
  const { data } = await httpsCallable<object, { devices: number }>(functions, "sendTestNotification")({});
  return data;
}

// ─── Roles: invites, guardians, consent (Cloud Functions) ───────────────────

/** Creates a new invite code for a team (parents) or club (coaches); replaces the old one. */
export async function createInvite(kind: "team" | "club", id: string): Promise<string> {
  const { data } = await httpsCallable<object, { code: string }>(functions, "manageInvite")({ kind, id, action: "create" });
  return data.code;
}

export async function revokeInvite(kind: "team" | "club", id: string): Promise<void> {
  await httpsCallable(functions, "manageInvite")({ kind, id, action: "revoke" });
}

export async function getInvite(code: string): Promise<InviteInfo> {
  const { data } = await httpsCallable<object, InviteInfo>(functions, "getInvite")({ code });
  return data;
}

/** Team invite: link the caller to `playerId` as a parent. Club invite: join the club. */
export async function acceptInvite(code: string, playerId?: string): Promise<{ kind: "team" | "club"; id: string }> {
  const { data } = await httpsCallable<object, { kind: "team" | "club"; id: string }>(functions, "acceptInvite")({
    code,
    playerId,
  });
  return data;
}

/** The coach removes a parent, or a parent leaves (guardianId omitted). */
export async function removeGuardian(ownerId: string, playerId: string, guardianId?: string): Promise<void> {
  await httpsCallable(functions, "removeGuardian")({ ownerId, playerId, guardianId });
}

/** A parent allows or withdraws publishing their child (withdrawing hides everything public). */
export async function setPublicConsent(ownerId: string, playerId: string, allow: boolean): Promise<void> {
  await httpsCallable(functions, "setPublicConsent")({ ownerId, playerId, allow });
}

/** Players the user is linked to as a parent (they live in their coaches' accounts). */
export async function getMyChildren(uid: string): Promise<Player[]> {
  const snap = await getDocs(query(collectionGroup(db, "players"), where("guardianIds", "array-contains", uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Player);
}

/** Cards of the user's children. */
export async function getChildrenCards(uid: string): Promise<Card[]> {
  const snap = await getDocs(
    query(collection(db, "cards"), where("guardianIds", "array-contains", uid), orderBy("createdAt", "desc"))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Card);
}

/** May this player (and their cards) be made public right now? */
export function canPublish(player: Pick<Player, "guardianIds" | "publicConsent"> | null | undefined): boolean {
  return !player?.guardianIds?.length || !!player.publicConsent;
}

// ─── Players ──────────────────────────────────────────────────────────────────

const defaultCareerStats: CareerStats = {
  matchesPlayed: 0,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  cleanSheets: 0,
  saves: 0,
  mvpCount: 0,
};

export async function getPlayers(userId: string): Promise<Player[]> {
  const q = query(
    collection(db, "users", userId, "players"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Player));
}

export async function getPlayerDoc(userId: string, playerId: string): Promise<Player | null> {
  const snap = await getDoc(doc(db, "users", userId, "players", playerId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Player;
}

export async function getPlayerBySlug(userId: string, slug: string): Promise<Player | null> {
  const q = query(
    collection(db, "users", userId, "players"),
    where("slug", "==", slug)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as Player;
}

export async function createPlayer(userId: string, data: Partial<Player>): Promise<Player> {
  const ref = await addDoc(collection(db, "users", userId, "players"), {
    userId,
    isPublic: false,
    careerStats: defaultCareerStats,
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, userId, careerStats: defaultCareerStats, isPublic: false, ...data } as Player;
}

export async function updatePlayer(
  userId: string,
  playerId: string,
  data: Partial<Player>
): Promise<void> {
  await updateDoc(doc(db, "users", userId, "players", playerId), updatePayload(data));
}

export async function deletePlayer(userId: string, playerId: string): Promise<void> {
  await deleteDoc(doc(db, "users", userId, "players", playerId));
}

export async function removePlayerFromTeam(userId: string, playerId: string): Promise<void> {
  await updateDoc(doc(db, "users", userId, "players", playerId), {
    teamId: deleteField(),
    updatedAt: serverTimestamp(),
  });
}

export async function getPublicPlayerBySlug(slug: string): Promise<Player | null> {
  const q = query(
    collectionGroup(db, "players"),
    where("slug", "==", slug),
    where("isPublic", "==", true)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as Player;
}

export async function generateUniquePlayerSlug(userId: string, displayName: string): Promise<string> {
  const base = generateSlug(displayName) || "hrac";
  let slug = base;
  let n = 2;
  while (true) {
    const existing = await getPlayerBySlug(userId, slug);
    if (!existing) return slug;
    slug = `${base}-${n++}`;
  }
}

// ─── Teams ────────────────────────────────────────────────────────────────────

export async function getTeams(coachId: string): Promise<Team[]> {
  const q = query(
    collection(db, "teams"),
    where("coachId", "==", coachId),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Team));
}

export async function getTeamDoc(teamId: string): Promise<Team | null> {
  const snap = await getDoc(doc(db, "teams", teamId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Team;
}

export async function createTeam(data: Partial<Team>): Promise<Team> {
  const ref = await addDoc(collection(db, "teams"), {
    memberIds: [],
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, memberIds: [], ...data } as Team;
}

export async function updateTeam(teamId: string, data: Partial<Team>): Promise<void> {
  await updateDoc(doc(db, "teams", teamId), updatePayload(data));
}

export async function deleteTeam(teamId: string): Promise<void> {
  await deleteDoc(doc(db, "teams", teamId));
}

// ─── Matches ──────────────────────────────────────────────────────────────────

export async function getMatches(teamId: string): Promise<Match[]> {
  const q = query(
    collection(db, "matches"),
    where("teamId", "==", teamId),
    orderBy("date", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Match));
}

export async function getMatchDoc(matchId: string): Promise<Match | null> {
  const snap = await getDoc(doc(db, "matches", matchId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Match;
}

export async function createMatch(data: Partial<Match>): Promise<Match> {
  const ref = await addDoc(collection(db, "matches"), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, ...data } as Match;
}

export async function updateMatch(matchId: string, data: Partial<Match>): Promise<void> {
  await updateDoc(doc(db, "matches", matchId), updatePayload(data));
}

// ─── Player match stats ───────────────────────────────────────────────────────

export async function getPlayerMatchStats(matchId: string): Promise<PlayerMatchStats[]> {
  const snap = await getDocs(
    collection(db, "matches", matchId, "playerStats")
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PlayerMatchStats));
}

function careerContribution(s: Partial<PlayerMatchStats> | null): CareerStats {
  return {
    matchesPlayed: s && (s.minutesPlayed ?? 0) > 0 ? 1 : 0,
    goals: s?.goals ?? 0,
    assists: s?.assists ?? 0,
    yellowCards: s?.yellowCards ?? 0,
    redCards: s?.redCards ?? 0,
    cleanSheets: s?.cleanSheet ? 1 : 0,
    saves: s?.saves ?? 0,
    mvpCount: s?.isMVP ? 1 : 0,
  };
}

// Saves one player's match stats and moves their career totals by the difference from what
// was stored before, in one transaction — re-saving the same match never double-counts.
export async function saveMatchStats(
  userId: string,
  matchId: string,
  playerId: string,
  data: Partial<PlayerMatchStats>
): Promise<void> {
  const statsRef = doc(db, "matches", matchId, "playerStats", playerId);
  const playerRef = doc(db, "users", userId, "players", playerId);

  await runTransaction(db, async (tx) => {
    const prevSnap = await tx.get(statsRef);
    const prev = prevSnap.exists() ? (prevSnap.data() as PlayerMatchStats) : null;
    const before = careerContribution(prev);
    const after = careerContribution({ ...prev, ...data });

    tx.set(
      statsRef,
      {
        ...data,
        matchId,
        playerId,
        ...(prev ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    const careerUpdates: Record<string, unknown> = {};
    for (const key of Object.keys(after) as (keyof CareerStats)[]) {
      const delta = after[key] - before[key];
      if (delta !== 0) careerUpdates[`careerStats.${key}`] = increment(delta);
    }
    if (Object.keys(careerUpdates).length > 0) {
      tx.update(playerRef, { ...careerUpdates, updatedAt: serverTimestamp() });
    }
  });
}

// ─── Cards ────────────────────────────────────────────────────────────────────

export async function getCards(userId: string): Promise<Card[]> {
  const q = query(
    collection(db, "cards"),
    where("userId", "==", userId),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Card));
}

export async function getCardDoc(cardId: string): Promise<Card | null> {
  const snap = await getDoc(doc(db, "cards", cardId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Card;
}

// The isPublic filter is required: rules only let non-owners list public cards.
export async function getPublicCardBySlug(shareSlug: string): Promise<Card | null> {
  const q = query(
    collection(db, "cards"),
    where("shareSlug", "==", shareSlug),
    where("isPublic", "==", true)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as Card;
}

// Guests may only list public cards, so the isPublic filter is required.
export async function getPublicCardsForPlayer(userId: string, playerId: string): Promise<Card[]> {
  const q = query(
    collection(db, "cards"),
    where("userId", "==", userId),
    where("playerId", "==", playerId),
    where("isPublic", "==", true)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Card))
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
}

// Readable by guests only when the player profile is public; otherwise resolves to null.
export async function getPublicPlayerDoc(userId: string, playerId: string): Promise<Player | null> {
  try {
    return await getPlayerDoc(userId, playerId);
  } catch {
    return null;
  }
}

// increment() keeps concurrent shares from rejecting each other (rules allow exactly +1).
export async function incrementCardShareCount(cardId: string): Promise<void> {
  await updateDoc(doc(db, "cards", cardId), {
    shareCount: increment(1),
    updatedAt: serverTimestamp(),
  });
}

export async function incrementCardPrintCount(cardId: string): Promise<void> {
  await updateDoc(doc(db, "cards", cardId), {
    printCount: increment(1),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Cards are created by the `createCard` Cloud Function, which enforces the monthly limit and
 * bumps the user's counter in the same transaction. Throws `functions/resource-exhausted`
 * when the limit is reached.
 */
export async function createCard(data: Partial<Card>): Promise<Card> {
  const { data: res } = await httpsCallable<{ card: Partial<Card> }, { id: string }>(
    functions,
    "createCard"
  )({ card: data });
  const created = await getCardDoc(res.id);
  return created ?? ({ id: res.id, aiStatus: "done", effect: "none", shareCount: 0, printCount: 0, isPublic: false, ...data } as Card);
}

/**
 * Creates an independent copy of a card ("save as new"), optionally with changes applied.
 * The server copies the card's own images so deleting either card never breaks the other,
 * and counts the copy against the monthly card limit (`functions/resource-exhausted`).
 */
export async function duplicateCard(sourceCardId: string, changes: Partial<Card> = {}): Promise<Card> {
  const { data: res } = await httpsCallable<{ card: Partial<Card>; sourceCardId: string }, { id: string }>(
    functions,
    "createCard"
  )({ card: changes, sourceCardId });
  const created = await getCardDoc(res.id);
  if (!created) throw new Error("Duplicated card not found.");
  return created;
}

export async function updateCard(cardId: string, data: Partial<Card>): Promise<void> {
  await updateDoc(doc(db, "cards", cardId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

const MAX_PHOTO_VERSIONS = 12; // mirrored in functions/src/index.ts (finishPhotoJob)

// Client-side photo edits (e.g. crop) join the same history as the AI steps.
export async function addCardPhotoVersion(
  cardId: string,
  url: string,
  label: string,
  sourceUrl: string,
  cutout: boolean
): Promise<Pick<Card, "photoUrl" | "photoVersions" | "photoCutout">> {
  const ref = doc(db, "cards", cardId);
  return runTransaction(db, async (tx) => {
    const card = (await tx.get(ref)).data() as Card | undefined;
    const history = card?.photoVersions?.length
      ? card.photoVersions
      : [{ url: sourceUrl, label: "Originál", at: Date.now() }];
    const next = [...history, { url, label, at: Date.now(), cutout }];
    const photoVersions =
      next.length > MAX_PHOTO_VERSIONS ? [next[0], ...next.slice(-(MAX_PHOTO_VERSIONS - 1))] : next;
    const patch = { photoUrl: url, photoVersions, photoCutout: cutout };
    tx.update(ref, { ...patch, updatedAt: serverTimestamp() });
    return patch;
  });
}

// Drops a failed edit from the history. The original (index 0) can't be removed; if the
// removed version is on the card, the card falls back to the newest remaining version.
export async function removeCardPhotoVersion(
  cardId: string,
  url: string
): Promise<Pick<Card, "photoUrl" | "photoVersions" | "photoCutout">> {
  const ref = doc(db, "cards", cardId);
  return runTransaction(db, async (tx) => {
    const card = (await tx.get(ref)).data() as Card | undefined;
    const versions = card?.photoVersions ?? [];
    if (versions[0]?.url === url) throw new Error("The original photo can't be removed.");
    const photoVersions = versions.filter((v) => v.url !== url);
    const patch: Pick<Card, "photoUrl" | "photoVersions" | "photoCutout"> = { photoVersions };
    if (card?.photoUrl === url) {
      const fallback = photoVersions[photoVersions.length - 1];
      patch.photoUrl = fallback?.url;
      patch.photoCutout = !!fallback?.cutout;
    }
    tx.update(ref, { ...patch, updatedAt: serverTimestamp() });
    return patch;
  });
}

export async function removeCardBackground(cardId: string): Promise<void> {
  await updateDoc(doc(db, "cards", cardId), updatePayload({ backgroundUrl: undefined }));
}

export async function deleteCard(cardId: string): Promise<void> {
  await deleteDoc(doc(db, "cards", cardId));
}

// ─── Templates ────────────────────────────────────────────────────────────────

export async function getTemplates(): Promise<Template[]> {
  const q = query(collection(db, "templates"), where("isActive", "==", true));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Template));
}

export async function getTemplateDoc(templateId: string): Promise<Template | null> {
  const snap = await getDoc(doc(db, "templates", templateId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Template;
}

// ─── Achievements ─────────────────────────────────────────────────────────────

export async function getAchievements(): Promise<Achievement[]> {
  const snap = await getDocs(collection(db, "achievements"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Achievement));
}

export async function getUserAchievements(userId: string): Promise<UserAchievement[]> {
  const snap = await getDocs(
    collection(db, "userAchievements", userId, "unlocked")
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as UserAchievement));
}

// ─── Clubs ────────────────────────────────────────────────────────────────────

export async function getClubDoc(clubId: string): Promise<Club | null> {
  const snap = await getDoc(doc(db, "clubs", clubId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Club;
}

export async function createClub(data: Partial<Club>): Promise<Club> {
  const ref = await addDoc(collection(db, "clubs"), {
    teamIds: [],
    memberCount: 0,
    subscriptionTier: "free" as const,
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, teamIds: [], memberCount: 0, subscriptionTier: "free", ...data } as Club;
}

export async function updateClub(clubId: string, data: Partial<Club>): Promise<void> {
  await updateDoc(doc(db, "clubs", clubId), updatePayload(data));
}

export async function getClubsByOwner(ownerId: string): Promise<Club[]> {
  const q = query(collection(db, "clubs"), where("ownerId", "==", ownerId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Club));
}

export async function deleteClub(clubId: string): Promise<void> {
  await deleteDoc(doc(db, "clubs", clubId));
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function getAdminStats(): Promise<{
  users: number;
  cards: number;
  clubs: number;
  templates: number;
}> {
  const [u, c, cl, t] = await Promise.all([
    getCountFromServer(collection(db, "users")),
    getCountFromServer(collection(db, "cards")),
    getCountFromServer(collection(db, "clubs")),
    getCountFromServer(collection(db, "templates")),
  ]);
  return {
    users: u.data().count,
    cards: c.data().count,
    clubs: cl.data().count,
    templates: t.data().count,
  };
}

export async function getAllUsers(limitCount = 100): Promise<User[]> {
  const q = query(
    collection(db, "users"),
    orderBy("createdAt", "desc"),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as User));
}

export async function getAllClubs(): Promise<Club[]> {
  const q = query(collection(db, "clubs"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Club));
}

export async function getAllTemplates(): Promise<Template[]> {
  const q = query(collection(db, "templates"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Template));
}

export async function createTemplate(data: Partial<Template>): Promise<Template> {
  const ref = await addDoc(collection(db, "templates"), {
    isActive: true,
    rarityRange: ["common", "uncommon", "rare"],
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, isActive: true, ...data } as Template;
}

export async function updateTemplate(
  templateId: string,
  data: Partial<Template>
): Promise<void> {
  await updateDoc(doc(db, "templates", templateId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTemplate(templateId: string): Promise<void> {
  await deleteDoc(doc(db, "templates", templateId));
}

// Stable IDs + merge make this safe to re-run: existing docs are updated, never duplicated.
async function upsertById(
  collectionName: string,
  items: { id: string; data: Record<string, unknown> }[]
): Promise<{ created: number; updated: number }> {
  const existing = new Set(
    (await getDocs(collection(db, collectionName))).docs.map((d) => d.id)
  );
  const batch = writeBatch(db);
  let created = 0;
  for (const { id, data } of items) {
    const isNew = !existing.has(id);
    if (isNew) created++;
    batch.set(
      doc(db, collectionName, id),
      {
        ...data,
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  await batch.commit();
  return { created, updated: items.length - created };
}

export async function seedDefaultData() {
  const templates = await upsertById(
    "templates",
    SEED_TEMPLATES.map(({ id, ...data }) => ({ id, data }))
  );
  const achievements = await upsertById(
    "achievements",
    SEED_ACHIEVEMENTS.map((a) => ({ id: a.key, data: { ...a } }))
  );
  return { templates, achievements };
}
