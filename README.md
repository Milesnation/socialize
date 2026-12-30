# Socialize

A full-stack social web app with multi-image posts, comments, likes, reposts, bookmarks, follows, notifications, direct messaging with voice notes, and 1:1 audio/video calls.

## Stack

- **App:** Next.js 16, React 19, TypeScript, Tailwind CSS, shadcn/ui
- **Database:** PostgreSQL on Neon via Prisma 7 (`@prisma/adapter-pg`)
- **Auth:** Neon Auth (`@neon/auth`)
- **Storage:** Neon Object Storage (`uploads` bucket via `files-sdk`)
- **Realtime:** Neon Realtime (`@neon/realtime`)
- **Calling:** Agora RTC (`agora-rtc-sdk-ng`, `agora-token`)

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   Fill in the values in `.env` (or run `npx neon@latest deploy` to provision Neon Postgres, Auth, Object Storage, and Realtime from `neon.ts`), then add your Agora App ID and certificate for calling.

3. Push the Prisma schema and optionally seed sample data:

   ```bash
   npx prisma db push
   npx tsx prisma/seed.ts
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

   The app runs at `http://localhost:3000`.

## Scripts

- `npm run dev` — start the Next.js dev server
- `npm run build` — generate Prisma Client and build for production
- `npm run start` — run the production server
- `npm run lint` — run ESLint

## Deployment

Deploy on Vercel with the environment variables from `.env.example` configured in your project settings. `npm run build` runs `prisma generate` automatically before `next build`.
