import { connection, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
import type { UserProfile } from "@/lib/types";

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

    const viewerFollows = viewerId
      ? await prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true },
        })
      : [];

    const excludeIds = new Set<string>();
    if (viewerId) excludeIds.add(viewerId);
    for (const f of viewerFollows) excludeIds.add(f.followingId);

    const excludedArray = Array.from(excludeIds);

    // Fetch random eligible user IDs directly from PostgreSQL
    const randomRows =
      excludedArray.length > 0
        ? await prisma.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "User"
            WHERE "id" NOT IN (${Prisma.join(excludedArray)})
            ORDER BY RANDOM()
            LIMIT ${limit}
          `
        : await prisma.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "User"
            ORDER BY RANDOM()
            LIMIT ${limit}
          `;

    const randomIds = randomRows.map((r) => r.id);
    if (randomIds.length === 0) {
      return NextResponse.json(
        { users: [] },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const [dbUsers, viewerFollowers] = await Promise.all([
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
              followingId: viewerId,
              followerId: { in: randomIds },
            },
            select: { followerId: true },
          })
        : Promise.resolve([]),
    ]);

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
        isFollowing: false,
        followsYou: followerSet.has(u.id),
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
