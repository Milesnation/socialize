import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { pgPool, prisma } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
import type { UserProfile } from "@/lib/types";

interface TargetUserRow {
  id: string;
  username: string;
  name: string;
  hideFollowers: boolean;
  hideFollowing: boolean;
  followersCount: number;
  followingCount: number;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  await connection();
  try {
    const { username: rawUsername } = await context.params;
    const cleanedUsername = decodeURIComponent(rawUsername).trim();
    if (!cleanedUsername) {
      return NextResponse.json({ error: "Invalid username." }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("type");
    const type: "followers" | "following" =
      rawType === "following" ? "following" : "followers";
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? "10", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(10, rawLimit))
      : 10;

    const targetResult = await pgPool.query<TargetUserRow>(
      `
        SELECT
          u."id",
          u."username",
          u."name",
          u."hideFollowers",
          u."hideFollowing",
          (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followingId" = u."id") AS "followersCount",
          (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followerId" = u."id") AS "followingCount"
        FROM "User" u
        WHERE LOWER(u."username") = LOWER($1)
        LIMIT 1
      `,
      [cleanedUsername]
    );

    const target = targetResult.rows[0];
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const viewer = await getSessionUser();
    const viewerId = viewer?.id ?? null;
    const isOwner = Boolean(viewerId && viewerId === target.id);

    const totalCount =
      type === "followers" ? target.followersCount : target.followingCount;
    const isHidden =
      type === "followers" ? target.hideFollowers : target.hideFollowing;

    // Enforce server-side privacy: never query or leak connection rows to other users
    if (!isOwner && isHidden) {
      return NextResponse.json(
        {
          protected: true,
          message: "User privacy protected",
          type,
          totalCount,
          followersCount: target.followersCount,
          followingCount: target.followingCount,
          isOwner: false,
          isHiddenFromOthers: true,
          users: [] as UserProfile[],
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const randomResult =
      type === "followers"
        ? await pgPool.query<{ id: string }>(
            `
              SELECT "followerId" AS "id"
              FROM "Follow"
              WHERE "followingId" = $1
              ORDER BY RANDOM()
              LIMIT $2
            `,
            [target.id, limit]
          )
        : await pgPool.query<{ id: string }>(
            `
              SELECT "followingId" AS "id"
              FROM "Follow"
              WHERE "followerId" = $1
              ORDER BY RANDOM()
              LIMIT $2
            `,
            [target.id, limit]
          );

    const randomIds = randomResult.rows.map((r) => r.id);
    if (randomIds.length === 0) {
      return NextResponse.json(
        {
          protected: false,
          type,
          totalCount,
          followersCount: target.followersCount,
          followingCount: target.followingCount,
          isOwner,
          isHiddenFromOthers: isOwner && isHidden,
          users: [] as UserProfile[],
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const [dbUsers, viewerFollows, viewerFollowers] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: randomIds } },
        include: {
          _count: {
            select: {
              followers: true,
              following: true,
              posts: true,
            },
          },
        },
      }),
      viewerId
        ? prisma.follow.findMany({
            where: {
              followerId: viewerId,
              followingId: { in: randomIds },
            },
            select: { followingId: true },
          })
        : Promise.resolve([]),
      viewerId
        ? prisma.follow.findMany({
            where: {
              followingId: viewerId,
              followerId: { in: randomIds },
            },
            select: { followerId: true },
          })
        : Promise.resolve([]),
    ]);

    const followingSet = new Set(viewerFollows.map((f) => f.followingId));
    const followerSet = new Set(viewerFollowers.map((f) => f.followerId));
    const byId = new Map(dbUsers.map((u) => [u.id, u]));
    const ordered = randomIds
      .map((id) => byId.get(id))
      .filter((u): u is NonNullable<typeof u> => Boolean(u));

    const users: UserProfile[] = await Promise.all(
      ordered.map(async (u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        email: "",
        bio: u.bio,
        location: u.location,
        website: u.website,
        avatarUrl: await resolveStoredMediaUrl(u.avatarUrl, u.avatarKey),
        bannerUrl: await resolveStoredMediaUrl(u.bannerUrl, u.bannerKey),
        createdAt: u.createdAt.toISOString(),
        followersCount: u._count.followers,
        followingCount: u._count.following,
        postsCount: u._count.posts,
        isFollowing: followingSet.has(u.id),
        followsYou: followerSet.has(u.id),
        isVerified: Boolean(u.isVerified),
      }))
    );

    return NextResponse.json(
      {
        protected: false,
        type,
        totalCount,
        followersCount: target.followersCount,
        followingCount: target.followingCount,
        isOwner,
        isHiddenFromOthers: isOwner && isHidden,
        users,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/profiles/[username]/connections]", err);
    return NextResponse.json(
      { error: "Failed to load connections." },
      { status: 500 }
    );
  }
}
