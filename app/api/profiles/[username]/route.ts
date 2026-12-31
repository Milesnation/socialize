import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { pgPool, prisma } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
import type { UserProfile } from "@/lib/types";

interface ProfileRow {
  id: string;
  username: string;
  name: string;
  email: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  bannerUrl: string | null;
  bannerKey: string | null;
  hideFollowers: boolean;
  hideFollowing: boolean;
  createdAt: Date;
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  await connection();
  try {
    const { username: rawUsername } = await context.params;
    const cleanedUsername = decodeURIComponent(rawUsername).trim();
    if (!cleanedUsername) {
      return NextResponse.json({ error: "Invalid username." }, { status: 400 });
    }

    const result = await pgPool.query<ProfileRow>(
      `
        SELECT
          u."id",
          u."username",
          u."name",
          u."email",
          u."bio",
          u."location",
          u."website",
          u."avatarUrl",
          u."avatarKey",
          u."bannerUrl",
          u."bannerKey",
          u."hideFollowers",
          u."hideFollowing",
          u."createdAt",
          (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followingId" = u."id") AS "followersCount",
          (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followerId" = u."id") AS "followingCount",
          (SELECT COUNT(*)::int FROM "Post" p WHERE p."authorId" = u."id") AS "postsCount"
        FROM "User" u
        WHERE LOWER(u."username") = LOWER($1)
        LIMIT 1
      `,
      [cleanedUsername]
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const viewer = await getSessionUser();
    const viewerId = viewer?.id ?? null;

    const [isFollowingRow, followsYouRow] =
      viewerId && viewerId !== row.id
        ? await Promise.all([
            prisma.follow.findUnique({
              where: {
                followerId_followingId: {
                  followerId: viewerId,
                  followingId: row.id,
                },
              },
              select: { followerId: true },
            }),
            prisma.follow.findUnique({
              where: {
                followerId_followingId: {
                  followerId: row.id,
                  followingId: viewerId,
                },
              },
              select: { followerId: true },
            }),
          ])
        : [null, null];

    const user: UserProfile = {
      id: row.id,
      username: row.username,
      name: row.name,
      email: viewerId === row.id ? row.email : "",
      bio: row.bio,
      location: row.location,
      website: row.website,
      avatarUrl: await resolveStoredMediaUrl(row.avatarUrl, row.avatarKey),
      bannerUrl: await resolveStoredMediaUrl(row.bannerUrl, row.bannerKey),
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : new Date(row.createdAt).toISOString(),
      followersCount: row.followersCount,
      followingCount: row.followingCount,
      postsCount: row.postsCount,
      isFollowing: Boolean(isFollowingRow),
      followsYou: Boolean(followsYouRow),
      hideFollowers: Boolean(row.hideFollowers),
      hideFollowing: Boolean(row.hideFollowing),
    };

    return NextResponse.json(
      { user },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/profiles/[username]]", err);
    return NextResponse.json(
      { error: "Failed to load profile." },
      { status: 500 }
    );
  }
}
