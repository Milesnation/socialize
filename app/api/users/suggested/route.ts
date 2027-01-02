import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { pgPool } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
import type { UserProfile } from "@/lib/types";

interface SuggestedUserRow {
  id: string;
  username: string;
  name: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  bannerUrl: string | null;
  bannerKey: string | null;
  isVerified: boolean;
  createdAt: Date;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  followsYou: boolean;
}

export async function GET(request: Request) {
  await connection();
  try {
    const viewer = await getSessionUser();
    const viewerId = viewer?.id ?? null;

    const { searchParams } = new URL(request.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? "6", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(20, rawLimit))
      : 6;

    // Single round-trip PostgreSQL query: excludes viewer & already-followed
    // users, picks random rows, and returns counts + followsYou in one pass.
    const result = viewerId
      ? await pgPool.query<SuggestedUserRow>(
          `
            SELECT
              u."id",
              u."username",
              u."name",
              u."bio",
              u."location",
              u."website",
              u."avatarUrl",
              u."avatarKey",
              u."bannerUrl",
              u."bannerKey",
              u."isVerified",
              u."createdAt",
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followingId" = u."id") AS "followersCount",
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followerId" = u."id") AS "followingCount",
              (SELECT COUNT(*)::int FROM "Post" p WHERE p."authorId" = u."id") AS "postsCount",
              EXISTS (
                SELECT 1 FROM "Follow" f
                WHERE f."followerId" = u."id" AND f."followingId" = $1
              ) AS "followsYou"
            FROM "User" u
            WHERE u."id" <> $1
              AND NOT EXISTS (
                SELECT 1 FROM "Follow" f
                WHERE f."followerId" = $1 AND f."followingId" = u."id"
              )
            ORDER BY RANDOM()
            LIMIT $2
          `,
          [viewerId, limit]
        )
      : await pgPool.query<SuggestedUserRow>(
          `
            SELECT
              u."id",
              u."username",
              u."name",
              u."bio",
              u."location",
              u."website",
              u."avatarUrl",
              u."avatarKey",
              u."bannerUrl",
              u."bannerKey",
              u."isVerified",
              u."createdAt",
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followingId" = u."id") AS "followersCount",
              (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followerId" = u."id") AS "followingCount",
              (SELECT COUNT(*)::int FROM "Post" p WHERE p."authorId" = u."id") AS "postsCount",
              FALSE AS "followsYou"
            FROM "User" u
            ORDER BY RANDOM()
            LIMIT $1
          `,
          [limit]
        );

    const users: UserProfile[] = await Promise.all(
      result.rows.map(async (u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        email: "",
        bio: u.bio,
        location: u.location,
        website: u.website,
        avatarUrl: await resolveStoredMediaUrl(u.avatarUrl, u.avatarKey),
        bannerUrl: await resolveStoredMediaUrl(u.bannerUrl, u.bannerKey),
        createdAt:
          u.createdAt instanceof Date
            ? u.createdAt.toISOString()
            : new Date(u.createdAt).toISOString(),
        followersCount: u.followersCount,
        followingCount: u.followingCount,
        postsCount: u.postsCount,
        isFollowing: false,
        followsYou: Boolean(u.followsYou),
        isVerified: Boolean(u.isVerified),
      }))
    );

    return NextResponse.json(
      { users },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/users/suggested]", err);
    return NextResponse.json(
      { error: "Failed to load suggested users." },
      { status: 500 }
    );
  }
}
