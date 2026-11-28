# fcards-web — Project Conventions

## What this app is

**Fotbalové Kartičky** (Football Cards Forge) is a Czech football trading card platform for children (6–16), parents, coaches, and clubs. It lets players generate personalized collector cards from real match stats and photos, with AI-powered styling, a rarity system, gamified XP/leveling, social sharing, and physical print export.

### User roles

| Role | Can do |
|---|---|
| Guest | Browse public cards and templates, create account |
| Player | Create cards, manage profile, collect and share |
| Parent | Manage child profiles, order prints, approve public sharing |
| Coach | Manage teams, create players, generate team card sets |
| Club Admin | Manage multiple teams, create seasons, custom branding/templates |
| Super Admin | Full platform management (users, payments, moderation, AI prompts) |

---

## Commands

```bash
npm run dev          # Dev server on localhost:3000
npm run build        # Production build
npm run lint         # ESLint

# Firebase Cloud Functions (in functions/ directory)
cd functions && npm run serve   # Local Functions emulator
cd functions && npm run deploy  # Deploy functions only
```

No test suite in v1 — do not attempt to run tests.

---

## Sibling projects for reference

```
c:\workspace\flive-web  — layout patterns, AppShell, auth flow reference
```

When unsure about a pattern, check flive-web first.

---

## Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 5 (strict mode) |
| UI | shadcn/ui (base-nova, Tailwind v4) |
| State | Zustand 5 |
| Forms | react-hook-form + zod |
| Toasts | react-hot-toast |
| Icons | lucide-react |
| Theming | next-themes (class-based, `.dark`) |
| i18n | next-intl 4 (Czech primary, English secondary) |
| Animation | framer-motion |
| Export | html-to-image (previews), jsPDF (print PDFs) |
| QR codes | qrcode.react |
| Dates | date-fns |
| Auth | Firebase Auth |
| Database | Firestore |
| Storage | Firebase Storage |
| Functions | Firebase Cloud Functions |
| Analytics | Firebase Analytics |
| AI text | Anthropic Claude via `@anthropic-ai/sdk` (Cloud Functions only) |
| AI images | Replicate API (Cloud Functions only) |
| PWA | Firebase Cloud Messaging + manifest.json |

---

## Architecture decisions

### Auth (client-side only)

- No Firebase Admin SDK, no session cookies, no server-side auth
- `AuthProvider` (`src/components/providers/AuthProvider.tsx`) listens to `onAuthStateChanged` → calls `getUserDoc` → writes to `useAuthStore`
- Route guards are in `AppShell` (client component) — not middleware
- **Race-condition fix**: call `setUser(newUser)` immediately on registration before `router.push`, so the store is populated before the redirect triggers AppShell's guard

### State management

Two Zustand stores, both defined in `src/store/`:
- `authStore.ts` — exports `useAuthStore`: `user`, `loading`, `setUser`, `setLoading`, `logout`
- `appStore.ts` — domain-namespaced sub-slices via separate `create()` calls, re-exported from one file: `usePlayersStore`, `useTeamsStore`, `useMatchesStore`, `useCardsStore`, `useAchievementsStore`

No other stores. No Zustand `combine`.

### Firestore access

All Firestore reads/writes go through `src/lib/firebaseServices.ts`. Never import `db` directly in components, stores, or hooks. Every document shape is defined in `src/types/index.ts`.

Every Firestore document has `createdAt: Timestamp` and `updatedAt: Timestamp`. User-scoped documents have `userId` or `ownerId` as a string field.

### Real-time listeners

No real-time Firestore listeners except one: while `card.aiStatus === "pending" | "processing"`, the card detail page opens an `onSnapshot` on `cards/{cardId}` to watch for AI completion. Close the listener when `aiStatus === "done" | "error"`.

### Card rendering / design system

- **One renderer**: `CardPreview` (HTML/CSS) draws every card — collection, detail, editor, public page, PNG download and print. Never add a second renderer.
- A card's look is `card.design: CardDesign` = shape × frame × layout × palette × pattern × finish (`src/lib/cardDesign.ts`). Presets are curated combos (`PRESETS`, with `requiredTier`); custom mixing needs `CUSTOM_DESIGN_TIER`. Older cards without `design` resolve via `resolveDesign()`.
- Shapes are CSS `clip-path` polygons in a 100 × 140 box; each declares `safeTop`/`safeBottom` so layouts keep badges/text inside the shape. Print draws the same outline as a cut line (`shapeOutline`).
- Size everything inside a card in `em`/`%` of the card (sizes sm/md/lg/xl set width + base font). `%` padding/margin resolve against width — use spacer elements or absolute `top`/`bottom` for vertical offsets.
- Export: `html-to-image` on the rendered card at `pixelRatio: 3` → `cards/{cardId}/output.png` → `card.imageUrl`. Print passes `flat` (no rarity glow halo).
- Photo layers: `card.backgroundUrl` (AI stadium) behind `card.photoUrl ?? player.photoURL`. `design.popOut` lets the player break out of window layouts (needs a background-removed photo).
- Illustrated backgrounds (marble, flames, crystal, neon burst…) are SVG data URIs drawn in the palette colours (`art()` in cardDesign.ts, turbulence filters for organic textures). `design.aura` spills light/smoke outside the card on screen only (skipped when `flat`). Signature names use `--font-script` (Great Vibes, set in `[locale]/layout.tsx`).
- Flags: SVGs from the `country-flag-icons` package copied to `public/flags/` (loaded per flag, not bundled). After updating the package, re-copy: `cp node_modules/country-flag-icons/3x2/*.svg public/flags/`. Czech names via `Intl.DisplayNames` (`components/card/Flag.tsx`).
- Visual direction (researched 2026-10): few iconic silhouettes, no dotted/striped decoration; gradients, stadium beams, geometric facets, giant jersey number, Topps-style refractor/prizm/lava/superfractor finishes, fine film grain. `interactive` cards tilt toward the pointer with a moving glare via registered CSS properties `--rx/--ry/--gx/--gy/--glare` (globals.css).

### AI calls

All Anthropic and Replicate API calls are made from Firebase Cloud Functions — **never from the client**. API keys are server-side only and never in `.env.local`. Keys are Firebase secrets declared with `defineSecret` and listed in each function's `secrets` option — v2 functions don't receive undeclared secrets.

Client flow:
1. Client calls Cloud Function HTTP endpoint: `POST /functionName { ...args }`
2. Function returns `{ jobId }` or updates card doc directly
3. Client opens `onSnapshot` on `cards/{cardId}` watching `aiStatus: "pending" | "processing" | "done" | "error"`
4. On `aiStatus === "done"`, read `card.imageUrl`

### Firebase Storage paths

```
users/{uid}/photos/{filename}          — player profile photos
cards/{cardId}/output.png              — generated/exported card image
cards/{cardId}/thumbnail.png           — collection grid thumbnail
clubs/{clubId}/logo/{filename}         — club logos
templates/{templateId}/preview.png    — template preview
```

### Privacy & consents (children's app — GDPR)

- `user.consents` (`UserConsents`): `termsVersion` must equal `LEGAL_VERSION` (`src/lib/legal.ts`) or `AppShell` shows `ConsentGate` instead of the app (covers Google sign-ups and old accounts). Bump `LEGAL_VERSION` when the terms/privacy policy change materially.
- Under 15 (Czech age of digital consent) the account must be created by a parent/guardian (`consents.age = "guardian"`).
- AI jobs need `consents.aiPhotosAt`: the client asks via `AIConsentDialog`, `startJob` in Cloud Functions refuses with `permission-denied` without it. New AI third parties go in `AI_PROCESSORS` (shown in the dialog and the privacy policy).
- Making a card public asks for confirmation; Firebase Analytics starts only after cookie opt-in (`CookieConsent`, `enableAnalytics`).
- `deleteAccount` callable erases all user data, files and the Auth login; Settings → Soukromí a účet also offers a JSON data export.
- Moderation: public card/player pages have `ReportButton` → `reportContent` callable (guests allowed; one doc per target in `reports/`, reporters deduped by uid or hashed IP). At `AUTO_HIDE_AT` (3) distinct reporters the content is hidden (`isPublic: false`, `moderation.hidden`) until a superAdmin decides in `/admin/moderation` (`moderateContent`: hide / restore / dismiss). Rules block owners from editing `moderation` or re-publishing hidden content.
- Legal pages `/[locale]/legal/privacy|terms` are drafts: fill `OPERATOR` and every `[DOPLNIT]`, and have a lawyer review them before launch.

### Roles, invites, parents

- `user.role` is picked by the user (`RolePicker` at sign-up / ConsentGate / Settings): player | parent | coach | clubAdmin (`SELF_ROLES`, `src/lib/roles.ts`); only an admin grants superAdmin. The role only shapes menu and dashboard — **permissions follow relationships**, never the role.
- Ownership stays with the coach: players live in `users/{coachId}/players`, cards belong to the coach. Parents join through the team invite (`/join/{code}`, `invites/{code}` docs) and link to their child: `player.guardianIds/guardianNames`, copied to `card.guardianIds` so rules let them read. Parent view: `/children`.
- While a player has guardians, publishing the player or a card needs `player.publicConsent` (rules `publishAllowed`). Withdrawing consent hides everything public at once.
- Club owners invite coaches (club invite → `club.memberIds`); coaches put teams into the club (`team.clubId`, rules check membership); the owner reads club teams.
- All link fields (guardianIds, publicConsent, memberIds, inviteCode, user.clubId) are written only by Cloud Functions in `functions/src/roles.ts`.

### Notifications

- `notifyUser(uid, msg)` in `functions/src/notify.ts`: in-app inbox `users/{uid}/notifications` (bell in the top bar) + web push to every device token in `users/{uid}/fcmTokens/{token}`, unless `user.notificationPrefs[type] === false`. New types: add to `NotificationType` in both `notify.ts` and `src/types`, and to Settings → Notifikace.
- Push needs `NEXT_PUBLIC_FIREBASE_VAPID_KEY` (web) and a production `APP_URL` in `functions/.env` (links in pushes). `public/sw.js` lets the FCM SDK draw notification messages itself — don't add a second `push` handler.

### Monetization gating

Feature flags via Firebase Remote Config — do not hardcode tier limits in components. Gate pattern:

```ts
if (!canGenerateCard(user, currentMonthCount)) {
  showUpgradeDialog();
  return;
}
```

Subscription tier is stored on `user.subscriptionTier`. All gating logic lives in `src/lib/subscriptionEngine.ts`.

**Billing mode** (`NEXT_PUBLIC_BILLING_MODE` on the web, `BILLING_MODE` in `functions/.env`, must match): `paid` = tiers + Stripe subscriptions; `free`/unset = everyone gets everything (`effectiveTier()` → `"club"` on client and server) except a monthly AI cap (`FREE_MODE_AI_CREDITS`). Always gate with `effectiveTier(user)`, never `user.subscriptionTier` directly. Stripe code lives in `functions/src/billing.ts` (Checkout, Customer Portal, `stripeWebhook` mirrors the subscription onto `users/{uid}.subscription` + `subscriptionTier`); setup steps in `docs/STRIPE.md`.

Client gates are for UX; anything that costs money or is a paid limit is enforced server-side: AI credits in `startJob`, the monthly card limit in the `createCard` callable (the only way to create a card — rules deny client creates and client writes to `cardsGeneratedThisMonth`/`cardsMonth`). Server copies of the limits (`AI_CREDITS_PER_MONTH`, `CARDS_PER_MONTH` in functions/src/index.ts) must match `TIER_LIMITS`.

### Color system

Gold palette — hue **75** (amber gold), NOT 285 (violet from flive-web). Use `oklch()` full values everywhere.

Opacity modifiers like `bg-primary/50` do **not** work with CSS variable-based colors. Always use `color-mix(in oklch, var(--token) XX%, transparent)` in raw CSS.

Dark mode is class-based: apply `.dark` to `<html>`. `next-themes` handles this automatically.

### i18n

- Middleware file: `src/proxy.ts` (NOT `middleware.ts` — next-intl requires this)
- Routing config: `src/i18n/routing.ts`
- Request config: `src/i18n/request.ts`
- All routes under `src/app/[locale]/`
- All user-facing strings via `useTranslations('namespace')` — never hardcode Czech or English strings in components
- Locale prefix: always (`/cs/...`, `/en/...`)

### Fonts

```ts
import { Inter, Oswald } from "next/font/google";
const inter   = Inter({ variable: "--font-sans",    subsets: ["latin"] });
const oswald  = Oswald({ variable: "--font-display", subsets: ["latin"] });
```

- `--font-sans` (Inter) — all UI text, body, forms
- `--font-display` (Oswald) — card headings, player names, score displays

### shadcn/ui

- Style: `base-nova`, CSS variables enabled, Tailwind v4
- Add new components: `npx shadcn@latest add <component>`
- All components in `src/components/ui/`
- Never use Radix UI or Base UI primitives directly — always go through shadcn wrappers

---

## Firestore collections

```
users/{uid}
users/{uid}/players/{playerId}
users/{uid}/fcmTokens/{token}             # push devices
users/{uid}/notifications/{id}            # inbox (Cloud Functions write)
invites/{code}                            # team/club invite codes (Cloud Functions only)
teams/{teamId}
teams/{teamId}/members/{userId}
matches/{matchId}
matches/{matchId}/playerStats/{playerId}
cards/{cardId}
collections/{collectionId}
achievements/{achievementId}              # global achievement definitions
userAchievements/{uid}/{achievementId}
templates/{templateId}
clubs/{clubId}
```

---

## Required environment variables

```bash
# Client-side (NEXT_PUBLIC_ prefix required)
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
NEXT_PUBLIC_FIREBASE_VAPID_KEY
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID

NEXT_PUBLIC_BILLING_MODE              # "paid" | "free" (default free)
NEXT_PUBLIC_FREE_MODE_AI_CREDITS      # display only, default 20

# Server-side secrets — Cloud Functions only (firebase functions:secrets:set), NEVER in .env.local
ANTHROPIC_API_KEY
REPLICATE_API_KEY
STRIPE_SECRET_KEY                     # placeholder value is fine while BILLING_MODE=free
STRIPE_WEBHOOK_SECRET

# Cloud Functions params — functions/.env (not secret)
BILLING_MODE, FREE_MODE_AI_CREDITS, APP_URL,
STRIPE_PRICE_PREMIUM_MONTHLY, STRIPE_PRICE_PREMIUM_YEARLY, STRIPE_PRICE_TEAM_MONTHLY, STRIPE_PRICE_TEAM_YEARLY
```

---

## Project structure

```
src/
├── app/
│   └── [locale]/
│       ├── layout.tsx               # Root layout: providers, fonts
│       ├── page.tsx                 # Public landing page
│       ├── (protected)/             # Auth-guarded routes (AppShell)
│       │   ├── layout.tsx
│       │   ├── page.tsx             # Dashboard
│       │   ├── players/
│       │   ├── teams/
│       │   ├── cards/
│       │   ├── studio/
│       │   ├── print/
│       │   ├── achievements/
│       │   └── settings/
│       ├── auth/                    # login, register, reset
│       ├── player/[slug]/           # Public player profile
│       ├── card/[shareSlug]/        # Public card viewer
│       └── admin/                  # Super Admin only
├── components/
│   ├── ui/                          # shadcn/ui primitives
│   ├── layout/                      # AppShell, AppSidebar, AppTopbar, AppBottomNav, PublicHeader
│   ├── providers/                   # AuthProvider, ThemeProvider wrapper
│   ├── card/                        # CardPreview, DesignGallery, RarityBadge, CardGeneratorWizard
│   ├── player/                      # PlayerCard, PlayerForm, PhotoUpload
│   ├── team/                        # TeamForm, TeamCard, TeamRoster, InvitePanel
│   ├── match/                       # MatchForm, StatsEntryForm
│   ├── editor/                      # EditorToolbar, ContentPanel, DesignBuilder
│   ├── studio/                      # AI Studio components
│   ├── print/                       # PrintFormatSelector, CardSelectionGrid
│   ├── collection/                  # CollectionGrid, CollectionFilters, SeasonAlbum
│   ├── achievements/                # AchievementCard, XPBar, LevelBadge
│   ├── share/                       # ShareButtons, QRCodePanel
│   ├── subscription/                # UpgradeDialog
│   ├── club/                        # ClubForm, ClubBrandingEditor
│   └── admin/                       # Admin UI components
├── lib/
│   ├── firebase.ts                  # Firebase init — exports auth, db, storage
│   ├── firebaseServices.ts          # All Firestore CRUD — only place db is used
│   ├── utils.ts                     # cn(), getFirebaseErrorMessage(), formatDate(), getRarityColor(), getLevelFromXP()
│   ├── cardEngine.ts                # Pure business logic: rarity, XP, card generation
│   ├── cardDesign.ts                # Design system: shapes, frames, palettes, patterns, finishes, presets
│   ├── cardExport.ts                # html-to-image PNG export + Storage upload
│   ├── achievementEngine.ts         # checkAchievements() pure function
│   ├── xpEngine.ts                  # addXP(), getLevelFromXP(), getUnlockables()
│   ├── printEngine.ts               # jsPDF export functions
│   ├── subscriptionEngine.ts        # Feature gating functions
│   └── shareUtils.ts                # Social share URL builders
├── store/
│   ├── authStore.ts                 # useAuthStore
│   └── appStore.ts                  # usePlayersStore, useTeamsStore, useMatchesStore, useCardsStore, useAchievementsStore
├── types/
│   └── index.ts                     # All domain types and interfaces
├── hooks/
│   ├── use-auth-forms.ts
│   ├── use-aggregate-stats.ts
│   ├── use-collection.ts
│   ├── use-card-editor.ts
│   ├── use-ai-generation.ts
│   ├── use-share.ts
│   └── use-subscription.ts
└── i18n/
    ├── routing.ts
    └── request.ts

messages/
├── cs.json                          # Czech strings (primary)
└── en.json                          # English strings

functions/                           # Firebase Cloud Functions (separate package.json)
├── src/
│   ├── index.ts                     # All callable function exports
│   ├── ai/                          # AI feature functions
│   └── notifications/               # FCM functions
└── package.json

scripts/
├── seed-templates.ts                # Seed initial card templates
└── seed-achievements.ts             # Seed achievement definitions

public/
├── manifest.json                    # PWA manifest
└── sw.js                            # Service worker
```
