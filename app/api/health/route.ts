import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const [{ ok }] = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    const [usersCount, postsCount] = await Promise.all([
      prisma.user.count(),
      prisma.post.count(),
    ]);

    return NextResponse.json(
      {
        status: ok === 1 ? "ok" : "degraded",
        services: {
          postgres: true,
          auth: Boolean(process.env.NEON_AUTH_BASE_URL),
          objectStorage: Boolean(
            process.env.AWS_ENDPOINT_URL_S3 && process.env.AWS_ACCESS_KEY_ID
          ),
          realtime: Boolean(
            process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET
          ),
        },
        counts: { users: usersCount, posts: postsCount },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/health]", err);
    return NextResponse.json(
      {
        status: "error",
        error: "Health check failed",
      },
      { status: 500 }
    );
  }
}
