# Socialize — v1 Implementation Plan

## 1. Goal Description

Build **Socialize**, a responsive, full-stack social media web application (Twitter/X + Instagram-inspired) on the user's initialized **Next.js 16.5.3** workspace. The app delivers public read-only browsing with authenticated posting (text + up to 4 images), a server-enforced 1-hour edit window for posts and comments, engagement (likes, flat comments, one-click reposts, private bookmarks), follow graphs, real-time notifications, random suggested users, search (users and posts), rich customizable user profiles, dark/light/system theming, full account management, and a complete **Real-Time Direct Messenger & Calling Suite** (Primary & Message Requests tabs, text/photo messages, browser-recorded voice notes with waveform playback, emoji reactions, live typing indicators, instant real-time notifications, and 1:1 Audio & Video calls) powered by **Neon Auth (Managed Better Auth)**, **Lakebase Postgres (Neon)**, **Neon Functions (WebSockets)**, **Prisma**, **UploadThing v7**, **Agora.io RTC**, **Tailwind CSS v4 + shadcn/ui**, and **Vercel**.

> [!NOTE]
> **UI Reference Handoff:** Visual tokens, typography, color palette, card styling, and spacing in Phases 4–6 will be aligned to the UI reference you provide before we begin writing UI components.

---

## 2. User Review Required

> [!IMPORTANT]
> **Next.js 16.5 Workspace Specifics Already Detected:**
> - Your initialized project runs **Next.js `16.5.3`**, **React `19.3.1`**, and **Tailwind CSS `4.3.3`** (`@tailwindcss/turbopack`) with a root `app/` directory (no `src/`).
> - `next.config.ts` has **`cacheComponents: true`** and **`partialPrefetching: true`** enabled. All dynamic Server Components (reading sessions or uncached Postgres queries) must be wrapped in `<Suspense>` boundaries, and deprecated route exports (`export const dynamic`, `export const runtime`) must not be used.
> - Request interception uses **`proxy.ts`** (Next 16 replacement for `middleware.ts`) wired to `auth.middleware()`.

> [!WARNING]
> **External Credentials & Production Checklist Required Before Full Verification:**
> 1. **Neon:** Project on an AWS region (`aws-us-east-1`, `aws-us-east-2`, `aws-eu-central-1`, or `aws-ap-southeast-1`) with `main` (prod) and `dev` (local) branches, `auth: true` enabled (`NEON_AUTH_BASE_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`), plus a generated `NEON_AUTH_COOKIE_SECRET` (`openssl rand -base64 32`).
> 2. **Neon Auth Production Config:** Enable "Verify email at signup" with 6-digit verification codes; shared SMTP (`auth@mail.myneon.app`) and shared Google OAuth work for local dev, while **production requires your own Google OAuth client credentials, custom SMTP, and registered Vercel Trusted Domains**.
> 3. **UploadThing v7:** Unified `UPLOADTHING_TOKEN` from the UploadThing dashboard (used for post/profile images, DM photos, and DM voice note audio).
> 4. **Agora.io RTC (Audio & Video Calls):** `NEXT_PUBLIC_AGORA_APP_ID` and server-only `AGORA_APP_CERTIFICATE` from Agora Console (10,000 free RTC minutes/month; tokens minted securely server-side via `agora-token`).
> 5. **Neon Function WebSocket (`functions/realtime`):** Deployed on the same Neon branch (`neon dev` locally, `neon deploy` in prod) for instant DM delivery, typing indicators, live notifications, online presence, and incoming call ringing/signaling (`NEXT_PUBLIC_REALTIME_WS_URL`).

---

## 3. System Architecture & Boundaries

```mermaid
flowchart LR
    Browser["Browser (Next.js App Router + React 19 + TanStack Query)"]
    Proxy["proxy.ts (Neon Auth middleware)"]
    RSC["Server Components (Initial Reads + Suspense)"]
    SA["Server Actions (Zod + Auth + Rate Limit + Mutations)"]
    API["Route Handlers (/api/auth, /api/uploadthing, /api/feed, /api/notifications, /api/search, /api/account, /api/calls/token)"]
    NeonFn["Neon Function WebSocket (DMs, Typing, Presence, Call Signaling, Live Notifications)"]
    Agora["Agora.io SD-RTN (1:1 Audio & Video Media Streams)"]
    NeonAuth["Neon Auth (Managed Better Auth, neon_auth schema)"]
    NeonDB["Lakebase Postgres on Neon (public schema via Prisma + pg)"]
    UT["UploadThing v7 (Images + Voice Notes + UTApi.deleteFiles)"]

    Browser --> Proxy
    Browser <-->|WSS + JWT| NeonFn
    Browser <-->|WebRTC Media| Agora
    Proxy --> RSC
    Proxy --> SA
    Proxy --> API
    RSC --> NeonDB
    RSC --> NeonAuth
    SA --> NeonDB
    SA --> NeonAuth
    SA --> UT
    API --> NeonAuth
    API --> NeonDB
    API --> UT
    NeonFn --> NeonDB
    NeonFn --> NeonAuth
```

### Key Architectural Rules
1. **Schema Isolation:** Neon Auth owns the `neon_auth` schema (`neon_auth.user`, `neon_auth.session`, etc.). Prisma manages **only** the `public` schema via `prisma.config.ts` (`DATABASE_URL_UNPOOLED` for CLI/migrations) and runtime `@prisma/adapter-pg` + `pg` (`DATABASE_URL` pooled + `attachDatabasePool` from `@vercel/functions` on Vercel).
2. **Identity Bridge (`ensureUserProfile()`):** Whenever a signed-in session hits a server read/mutation and no `public.User` exists for `session.user.id`, we lazily upsert a `public.User` row with a collision-safe, normalized lowercase handle derived from the user's email/name (avoiding reserved routes).
3. **Defense-in-Depth Auth:** `proxy.ts` gates private routes (`/settings`, `/notifications`, `/bookmarks`), while **every** Server Action and protected Route Handler independently calls `await auth.getSession()` and verifies ownership before mutating data.
4. **Coordinated Account Deletion:** Deleting an account calls our dedicated `POST /api/account/delete` handler first (collects all `fileKey`s for the user's avatar, banner, and post images → calls `UTApi.deleteFiles()` → hard-deletes `public.User` with FK cascades) and then completes Neon Auth `authClient.deleteUser()` + sign-out, guaranteeing zero orphaned files or rows.
5. **Real-Time Messaging, Typing, Notifications & Calling Architecture:**
   - **Neon Function WebSocket (`functions/realtime/index.ts`)**: Browser connects directly with a short-lived Neon Auth JWT (`?token=`), verified against `NEON_AUTH_JWKS_URL`. Includes 25s application heartbeat, Postgres-backed cross-isolate fan-out, and capped exponential backoff reconnect. Pushes instant `message:new`, `message:reaction`, `typing:start|stop`, `notification:new`, `presence:update`, and `call:invite|accept|decline|end` events.
   - **Agora.io RTC (`agora-rtc-sdk-ng@4.25` + `agora-rtc-react@2.5` + `agora-token@2.0`)**: Client components are dynamically imported with `{ ssr: false }`. Only accepted conversations can initiate calls. Server route `POST /api/calls/token` verifies session + conversation membership + accepted status and mints a short-lived `RtcTokenBuilder` token for ephemeral channel `call_<callId>`.
   - **Message Requests Gate**: Anyone can send a DM. If the recipient does not follow the sender, the thread lands in **Requests** (sender cannot start Audio/Video calls until the recipient clicks **Accept**).
   - **Voice Notes**: Browser records `audio/webm` (or `audio/mp4` on Safari) via `MediaRecorder`, computes waveform amplitude bars client-side, uploads audio via UploadThing v7 (`voiceNotes` route, max 8 MB), and persists URL + duration + waveform JSON in Postgres.

---

## 4. Data Model (Prisma — `public` Schema)

```mermaid
erDiagram
    User ||--o{ Post : authors
    User ||--o{ Comment : writes
    User ||--o{ Like : gives
    User ||--o{ Repost : shares
    User ||--o{ Bookmark : saves
    User ||--o{ Follow : follows
    User ||--o{ Follow : followed_by
    User ||--o{ Notification : receives
    User ||--o{ Notification : triggers
    Post ||--o{ PostImage : has
    Post ||--o{ Comment : receives
    Post ||--o{ Like : receives
    Post ||--o{ Repost : receives
    Post ||--o{ Bookmark : bookmarked_in
    Post ||--o{ Notification : referenced_by
    Comment ||--o{ Notification : referenced_by
```

### Prisma Models (`prisma/schema.prisma`)
- **`User`**
  - `id String @id @default(cuid())`
  - `authUserId String @unique` (matches `neon_auth.user.id`)
  - `username String @unique` (lowercase `^[a-z0-9_]{3,30}$`, reserved words blocked)
  - `name String` (max 60 chars)
  - `email String @unique` (synced cache from Neon Auth)
  - `bio String?` (max 200 chars)
  - `location String?` (max 60 chars)
  - `website String?` (validated `http://` or `https://` URL, max 200 chars)
  - `avatarUrl String?`, `avatarFileKey String?`
  - `bannerUrl String?`, `bannerFileKey String?`
  - `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`
- **`Post`**
  - `id String @id @default(cuid())`
  - `authorId String` → `User.id` (`onDelete: Cascade`)
  - `content String?` (max 500 chars; invariant: `content` non-empty OR `images.length >= 1`)
  - `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, `editedAt DateTime?`
  - Indexes: `@@index([createdAt(sort: Desc), id(sort: Desc)])`, `@@index([authorId, createdAt(sort: Desc)])`
- **`PostImage`**
  - `id String @id @default(cuid())`
  - `postId String` → `Post.id` (`onDelete: Cascade`)
  - `url String` (UploadThing `ufsUrl`), `fileKey String` (for `UTApi.deleteFiles`), `order Int` (`0..3`), `width Int?`, `height Int?`
  - Index: `@@index([postId, order])`
- **`Comment`**
  - `id String @id @default(cuid())`
  - `postId String` → `Post.id` (`onDelete: Cascade`)
  - `authorId String` → `User.id` (`onDelete: Cascade`)
  - `content String` (1–300 chars)
  - `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, `editedAt DateTime?`
  - Indexes: `@@index([postId, createdAt(sort: Asc), id(sort: Asc)])`, `@@index([authorId])`
- **`Like`**
  - `id String @id @default(cuid())`, `userId String`, `postId String`, `createdAt DateTime @default(now())`
  - `@@unique([userId, postId])`, `@@index([userId, createdAt(sort: Desc)])`, `@@index([postId])`
- **`Repost`**
  - `id String @id @default(cuid())`, `userId String`, `postId String`, `createdAt DateTime @default(now())`
  - `@@unique([userId, postId])`, `@@index([userId, createdAt(sort: Desc), id(sort: Desc)])`, `@@index([postId])`
- **`Bookmark`**
  - `id String @id @default(cuid())`, `userId String`, `postId String`, `createdAt DateTime @default(now())`
  - `@@unique([userId, postId])`, `@@index([userId, createdAt(sort: Desc)])`
- **`Follow`**
  - `followerId String`, `followingId String`, `createdAt DateTime @default(now())`
  - `@@id([followerId, followingId])`, `@@index([followingId])` (app + DB check: `followerId !== followingId`)
- **`Notification`**
  - `id String @id @default(cuid())`
  - `recipientId String` → `User.id` (`onDelete: Cascade`)
  - `actorId String` → `User.id` (`onDelete: Cascade`)
  - `type NotificationType` (`FOLLOW | LIKE | COMMENT | REPOST | MESSAGE | MISSED_CALL`)
  - `postId String?` → `Post.id` (`onDelete: Cascade`)
  - `commentId String?` → `Comment.id` (`onDelete: Cascade`)
  - `conversationId String?` → `Conversation.id` (`onDelete: Cascade`)
  - `read Boolean @default(false)`
  - `createdAt DateTime @default(now())`
  - Indexes: `@@index([recipientId, read, createdAt(sort: Desc)])`, `@@index([recipientId, createdAt(sort: Desc), id(sort: Desc)])`
- **`Conversation`**
  - `id String @id @default(cuid())`
  - `status ConversationStatus` (`ACCEPTED | REQUEST`) — `REQUEST` when recipient doesn't follow initiator
  - `initiatorId String` → `User.id` (`onDelete: Cascade`)
  - `lastMessageAt DateTime @default(now())`
  - `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`
- **`ConversationParticipant`**
  - `conversationId String`, `userId String`, `lastReadAt DateTime?`, `muted Boolean @default(false)`
  - `@@id([conversationId, userId])`, `@@index([userId])`
- **`Message`**
  - `id String @id @default(cuid())`
  - `conversationId String` → `Conversation.id` (`onDelete: Cascade`)
  - `senderId String` → `User.id` (`onDelete: Cascade`)
  - `type MessageType` (`TEXT | IMAGE | VOICE | CALL_EVENT`)
  - `content String?` (text caption or message body, ≤2000 chars)
  - `mediaUrl String?`, `mediaFileKey String?` (UploadThing URL/key for photo or voice note)
  - `audioDurationSec Int?`, `audioWaveform Json?` (array of normalized bars for voice note player)
  - `callType CallType?` (`AUDIO | VIDEO`), `callStatus CallStatus?` (`COMPLETED | MISSED | DECLINED`), `callDurationSec Int?`
  - `createdAt DateTime @default(now())`
  - Index: `@@index([conversationId, createdAt(sort: Asc), id(sort: Asc)])`
- **`MessageReaction`**
  - `id String @id @default(cuid())`, `messageId String` (cascade), `userId String` (cascade), `emoji String`, `createdAt DateTime @default(now())`
  - `@@unique([messageId, userId, emoji])`, `@@index([messageId])`
- **`CallSession`**
  - `id String @id @default(cuid())`, `conversationId String` (cascade), `callerId String`, `calleeId String`, `channelName String @unique`, `type CallType` (`AUDIO | VIDEO`), `status CallSessionStatus` (`RINGING | ACTIVE | ENDED | MISSED | DECLINED`), `startedAt DateTime @default(now())`, `endedAt DateTime?`

---

## 5. Core Domain Rules & Guardrails

| Rule | Enforcement Point | Exact Behavior |
|---|---|---|
| **1-Hour Edit Window** | Shared pure helper `isWithinEditWindow(createdAt, now)` + Server Actions | `now.getTime() - createdAt.getTime() <= 60 * 60 * 1000`. Applies to both **Posts** and **Comments**. UI hides edit trigger once expired; server strictly rejects expired mutations with `403` / structured error. |
| **Post Edit Media Cleanup** | `updatePostAction` | Validates final state still has non-empty text OR 1–4 images. Computes removed `PostImage.fileKey`s, updates DB transactionally (`editedAt = new Date()`), then calls `utapi.deleteFiles(removedKeys)` (best-effort with error logging). |
| **Self-Action Guard** | Follow & Notification services | Users cannot follow themselves. Liking, commenting on, or reposting one's own post never creates a `Notification` row. |
| **Toggle Notification Hygiene** | `toggleLikeAction`, `toggleRepostAction`, `toggleFollowAction` | Unliking / unreposting / unfollowing deletes the corresponding notification row (matching `actorId`, `recipientId`, `type`, `postId`) to prevent notification spam on repeated clicks. |
| **Validation Limits** | `lib/validations/*` (Zod) | Post text ≤ 500 chars; 0–4 images (4 MB max, JPEG/PNG/WebP); Comment 1–300 chars; Username 3–30 chars `^[a-z0-9_]+$` (no reserved slugs); Bio ≤ 200 chars; Website valid `http(s)` URL. |
| **Write Rate Limiting** | `lib/rate-limit.ts` | Lightweight Postgres-backed burst limiter for high-cost writes (e.g., max 10 posts / 10 min, 20 comments / 10 min) + in-memory guard for rapid toggle bursts — works consistently across Vercel serverless instances without Redis. |
| **Feed Ordering (Following Tab)** | `lib/queries/feed.ts` | Merges original posts by followed users (and self) + one-click reposts by followed users ordered by activity timestamp (`repost.createdAt` or `post.createdAt`) with stable cursor pagination (20/page) and deduplication if the same post appears twice on a page. |
| **Suggested Users** | `lib/queries/users.ts` | Returns 3–5 random users excluding self and users already followed (for guests: 3–5 random users), using an indexed Postgres query (`ORDER BY RANDOM() LIMIT 5` scoped to unfollowed candidates). |

---

## 6. Proposed Changes (File-by-File Plan)

### Phase 0: Dependencies, Tooling & Configuration
- #### [MODIFY] `package.json`
  - Install runtime packages: `@neon/auth`, `@better-auth-ui/core`, `@better-auth-ui/react`, `@tanstack/react-query`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@vercel/functions`, `uploadthing`, `@uploadthing/react`, `zod`, `lucide-react`, `next-themes`, `sonner`, `date-fns`.
  - Install dev packages: `prisma`, `@types/pg`, `dotenv`, `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `tsx`.
  - Initialize shadcn/ui (`npx shadcn@latest init`), add core UI primitives (`button`, `card`, `dialog`, `alert-dialog`, `dropdown-menu`, `avatar`, `tabs`, `input`, `textarea`, `badge`, `skeleton`, `separator`, `tooltip`, `scroll-area`, `sonner`), add `@better-auth-ui/auth` & `@better-auth-ui/user-button`, then pin `npm i better-auth@~1.7.12` per Neon Auth requirements.
  - Add scripts: `"db:generate"`, `"db:migrate"`, `"db:push"`, `"db:seed"`, `"test"`, `"typecheck"`.
- #### [MODIFY] `next.config.ts`
  - Preserve `cacheComponents: true`, `partialPrefetching: true`, and `turbopack` Tailwind v4 rules.
  - Add `images.remotePatterns` for UploadThing (`*.ufs.sh`, `utfs.io`) and Google avatars (`lh3.googleusercontent.com`).
- #### [NEW] `neon.ts`
  - Declare Neon Infrastructure-as-Code (`defineConfig({ auth: true })`) for branch-first `dev` / `main` workflow.
- #### [NEW] `.env.example`
  - Document `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `UPLOADTHING_TOKEN`, `NEXT_PUBLIC_APP_URL`.

---

### Phase 1: Database & Prisma Layer
- #### [NEW] `prisma.config.ts`
  - Configure Prisma CLI migrations to use `DATABASE_URL_UNPOOLED` (falling back to `DATABASE_URL`).
- #### [NEW] `prisma/schema.prisma`
  - Full data model from Section 4 scoped strictly to the `public` schema.
- #### [NEW] `lib/prisma.ts`
  - Singleton `PrismaClient` using `@prisma/adapter-pg` + `pg.Pool` (attached via `@vercel/functions` `attachDatabasePool` when running on Vercel) targeting pooled `DATABASE_URL`.
- #### [NEW] `prisma/seed.ts`
  - Idempotent development seed script creating sample users, posts (text + placeholder images), follows, comments, likes, reposts, bookmarks, and notifications for immediate local UI testing.

---

### Phase 2: Neon Auth, Session Sync & Route Protection
- #### [NEW] `lib/auth/server.ts`
  - `createNeonAuth({ baseUrl: process.env.NEON_AUTH_BASE_URL!, cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! } })`.
- #### [NEW] `lib/auth/client.ts`
  - `createAuthClient()` from `@neon/auth/next` (no arguments; uses same-origin proxy).
- #### [NEW] `lib/auth/session.ts`
  - `getCurrentUser()` and `requireCurrentUser()` helpers that read `await auth.getSession()`, call `ensureUserProfile(session.user)` to lazily sync/create `public.User` with a unique handle, and return the typed app user.
- #### [NEW] `app/api/auth/[...path]/route.ts`
  - Export `{ GET, POST, PUT, DELETE, PATCH } = auth.handler()`.
- #### [NEW] `proxy.ts`
  - Export `default auth.middleware({ loginUrl: "/auth/sign-in", publicRoutes: ["/", "/profile", "/post", "/search", "/api/uploadthing", "/api/feed", "/api/search"] })` with the standard catch-all matcher excluding `_next/static`, `_next/image`, and `favicon.ico`.
- #### [NEW] `components/providers/app-providers.tsx`
  - Wraps app in `ThemeProvider` (`next-themes`, System/Light/Dark), `QueryClientProvider`, Better Auth UI `<AuthProvider>` (with safe `getSafeRedirectTo` navigation + `requireEmailVerification: true` matching the Neon branch setting), and `<Toaster />` (Sonner).
- #### [NEW] `app/auth/[path]/page.tsx`
  - Dynamic auth views (`/auth/sign-in`, `/auth/sign-up`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`) rendering Better Auth UI `<Auth path={path} />` for Google OAuth + Email/Password with 6-digit verification code.

---

### Phase 3: UploadThing Media Pipeline & Domain Logic
- #### [NEW] `app/api/uploadthing/core.ts` & `app/api/uploadthing/route.ts`
  - Authenticated UploadThing v7 FileRouter (`middleware` verifies `auth.getSession()`):
    - `postImages`: images (JPEG/PNG/WebP), max `4MB`, max `4` files.
    - `profileAvatar`: image, max `4MB`, max `1` file.
    - `profileBanner`: image, max `4MB`, max `1` file.
  - Returns `{ url: file.ufsUrl, key: file.key }` to client callbacks.
- #### [NEW] `lib/uploadthing.ts` & `lib/uploadthing-server.ts`
  - Typed client hooks (`generateReactHelpers`) and server-side `deleteUploadedFiles(keys: string[])` wrapping `UTApi.deleteFiles()`.
- #### [NEW] `lib/domain/edit-window.ts`
  - Pure, unit-tested helpers: `EDIT_WINDOW_MS = 60 * 60 * 1000`, `isWithinEditWindow(createdAt, now)`, `getRemainingEditMs(createdAt, now)`.
- #### [NEW] `lib/domain/username.ts`
  - Pure, unit-tested helpers: `RESERVED_USERNAMES`, `normalizeUsername()`, `generateUniqueUsername(base, existsCheck)`.
- #### [NEW] `lib/validations/*` (`post.ts`, `comment.ts`, `profile.ts`, `search.ts`)
  - Strict Zod schemas for every mutation and query parameter.
- #### [NEW] `lib/rate-limit.ts`
  - Burst-protection helper for post/comment/profile mutations.

---

### Phase 4: Server Queries, Server Actions & API Route Handlers
- #### [NEW] `lib/queries/` (`feed.ts`, `posts.ts`, `profiles.ts`, `notifications.ts`, `users.ts`, `search.ts`)
  - Typed Prisma queries returning hydrated DTOs (counts, `viewerHasLiked`, `viewerHasReposted`, `viewerHasBookmarked`, `viewerIsFollowing`, `canEdit`, `repostedBy`).
- #### [NEW] `app/actions/` (`posts.ts`, `comments.ts`, `engagement.ts`, `follows.ts`, `profile.ts`, `notifications.ts`)
  - `createPostAction`, `updatePostAction` (1-hr check + UploadThing diff cleanup), `deletePostAction` (ownership + UploadThing cleanup)
  - `createCommentAction`, `updateCommentAction` (1-hr check), `deleteCommentAction`
  - `toggleLikeAction`, `toggleRepostAction`, `toggleBookmarkAction`
  - `toggleFollowAction` (blocks self-follow, manages notification)
  - `updateProfileAction` (validates unique username, cleans replaced avatar/banner UploadThing files)
  - `markNotificationReadAction`, `markAllNotificationsReadAction`
- #### [NEW] Route Handlers
  - `app/api/feed/route.ts` — cursor-paginated `global` & `following` feeds (`?tab=global|following&cursor=...`)
  - `app/api/notifications/route.ts` & `app/api/notifications/unread-count/route.ts` — paginated notification feed & lightweight polling endpoint
  - `app/api/search/route.ts` — cursor-paginated search (`?q=...&type=posts|users&cursor=...`)
  - `app/api/account/delete/route.ts` — authenticated pre-delete cleanup (UploadThing file keys + `public.User` cascade delete) coordinated with Neon Auth `deleteUser()`

---

### Phase 5: App Shell & Core UI (Aligned to User's UI Reference)
> [!NOTE]
> Before writing these files, we will review your UI reference and capture its exact palette, typography, radius, elevation, and layout tokens in `app/globals.css`.

- #### [MODIFY] `app/layout.tsx` & `app/globals.css`
  - Mount `AppProviders`, responsive 3-column shell (Left Sidebar Nav + Create Post CTA, Center Main Column, Right Rail with Search bar + Auth Card for guests / Who to Follow for all), and Mobile Bottom Tab Bar + Floating Compose button.
- #### [NEW] `components/layout/`
  - `app-shell.tsx`, `left-sidebar.tsx`, `right-sidebar.tsx`, `mobile-bottom-nav.tsx`, `theme-toggle.tsx`, `suggested-users-card.tsx`, `guest-auth-card.tsx`.
- #### [NEW] `components/posts/`
  - `post-composer.tsx` (text counter `0/500`, multi-image uploader up to 4 images with preview, reorder/remove, UploadThing progress, cleanup of removed draft uploads)
  - `post-card.tsx` (author header, repost banner if reposted, relative timestamp + "Edited" badge, responsive 1/2/3/4-image grid + lightbox viewer, optimistic Like / Comment / Repost / Bookmark actions, owner menu with live 1-hour Edit dialog + Delete confirmation `AlertDialog`)
  - `edit-post-dialog.tsx` (shows remaining edit countdown, edits text + adds/replaces/removes images)
  - `feed-stream.tsx` (Global / Following tabs + cursor-paginated infinite scroll + empty/error/skeleton states)
- #### [NEW] `components/comments/`
  - `comment-section.tsx`, `comment-item.tsx` (inline/dialog 1-hour edit with "Edited" badge, delete confirmation dialog, deep-link highlight when navigated from a comment notification `#comment-[id]`).

---

### Phase 6: Pages (Feed, Post Detail, Profiles, Notifications, Search, Settings)
- #### [MODIFY] `app/page.tsx`
  - Public homepage: `<Suspense>`-wrapped feed stream (Global default; Following tab when signed in) + inline composer for signed-in users.
- #### [NEW] `app/post/[id]/page.tsx`
  - Full post view + complete comment list + comment composer + anchor highlight for `#comment-[id]`.
- #### [NEW] `app/profile/[username]/page.tsx`
  - Rich profile header (banner, avatar, display name, `@username`, bio, location, website link, joined date, follower/following counts, Follow/Following button or Edit Profile modal) + tabs: **Posts** (with reposts), **Likes**, and **Bookmarks** (visible only on own profile).
- #### [NEW] `app/bookmarks/page.tsx`
  - Dedicated private saved-posts route for quick left-nav access (protected).
- #### [NEW] `app/notifications/page.tsx`
  - Protected notifications feed showing actor avatar, action text, **post preview AND specific comment content** for comment notifications, unread dot, click-to-mark-read + jump to `/post/[id]#comment-[id]` or `/profile/[username]`, and "Mark all as read" button.
- #### [NEW] `app/search/page.tsx`
  - Public search page with debounced query input + Users / Posts tabs + cursor pagination.
- #### [NEW] `app/settings/page.tsx`
  - Protected Account & Preferences hub:
    - Profile & Appearance tab (Quick Edit Profile + Light/Dark/System selector)
    - Account Security tab (change primary email, manage connected OAuth accounts like Google, view & revoke active devices/sessions via Neon Auth / Better Auth UI)
    - Danger Zone tab (Delete Account confirmation modal invoking `/api/account/delete` cleanup → `authClient.deleteUser()` → redirect to `/`).

---

### Phase 7: Automated Tests, Build & End-to-End Verification
- #### [NEW] `vitest.config.ts` & `tests/`
  - `tests/domain/edit-window.test.ts` — boundary tests at `0m`, `59m59s`, `60m00s`, `60m01s`.
  - `tests/domain/username.test.ts` — normalization, reserved-word blocking, collision suffix generation.
  - `tests/validations/schemas.test.ts` — post (empty text+no images rejected, >500 chars rejected, >4 images rejected), comment (>300 chars rejected), profile URL validation.
  - `tests/actions/invariants.test.ts` — mocked Prisma/Auth tests verifying unauthenticated rejections (`401`), non-owner edit/delete rejections (`403`), expired 1-hour edit rejection (`403`), self-follow rejection, no self-notification on like/repost/comment, and notification cleanup on unlike/unrepost/unfollow.

---

## 7. Verification Plan

### Automated Verification
Run all checks from `/Users/milesnation/Downloads/Web apps/socialize`:
1. **Typecheck:** `npm run typecheck` (`tsc --noEmit`) — zero errors.
2. **Lint:** `npm run lint` — zero errors.
3. **Unit & Invariant Tests:** `npm test` (`vitest run`) — all test suites green.
4. **Production Build:** `npm run build` (`next build`) — verifies Next.js 16.5 `cacheComponents` `<Suspense>` boundaries, `proxy.ts`, Prisma client generation, and zero route/SSR errors.

### Manual & Browser Walkthrough Verification
Verify every core journey live in Chrome (desktop 1440px + mobile 390px, Light & Dark mode):
1. **Guest Experience:** Visit `/` signed out → browse feed, visit `/profile/[username]`, search `/search`, click Like/Comment/Follow → prompted to sign in; visiting `/settings` or `/notifications` redirects to `/auth/sign-in`.
2. **Auth Flows:** Sign up with Email/Password + 6-digit verification code (and test Google OAuth); reload page to verify session persistence; verify auto-generated unique handle works at `/profile/[username]`.
3. **Post Lifecycle:** Create text-only, image-only, and text + 4-image posts → edit text and remove/replace an image within 1 hour → confirm "Edited" badge appears and removed file is deleted from UploadThing → verify expired post (>1h via DB timestamp test) hides edit UI and blocks server edit → delete post via confirmation dialog.
4. **Engagement & Notifications:** With two accounts, test Follow, Like, Repost, Bookmark, and Comment (edit + delete comment) → confirm unread badge updates via polling/focus refresh → click comment notification to verify both post & exact comment are shown and jump highlights the comment → test "Mark all as read".
5. **Discovery & Profile:** Check "Who to Follow" excludes self and already-followed users; edit profile (name, username, bio, location, website, avatar, banner); verify Posts/Likes/Bookmarks tabs.
6. **Account Settings & Deletion:** Inspect `/settings` (email change, connected accounts, active devices/sessions, sign out) → test Delete Account on a disposable test user and verify `public.User`, cascaded posts/comments/notifications, `neon_auth.user`, and UploadThing files are all removed cleanly.
