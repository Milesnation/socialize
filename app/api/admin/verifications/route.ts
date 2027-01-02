import { connection, NextResponse } from "next/server";
import { isAdminUser } from "@/lib/auth/admin";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getPresignedReadUrl, resolveStoredMediaUrl } from "@/lib/storage";
import type { VerificationRequestDTO } from "@/lib/types";

export async function GET(request: Request) {
  await connection();
  const viewer = await getSessionUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminUser(viewer)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawStatus = (searchParams.get("status") ?? "PENDING").toUpperCase();
    const statusFilter =
      rawStatus === "PENDING" ||
      rawStatus === "APPROVED" ||
      rawStatus === "REJECTED"
        ? rawStatus
        : undefined;

    const [rows, pendingCount, approvedCount, rejectedCount] =
      await Promise.all([
        prisma.verificationRequest.findMany({
          where: statusFilter ? { status: statusFilter } : undefined,
          orderBy: [{ createdAt: "desc" }],
          take: 100,
          include: {
            user: {
              include: {
                _count: {
                  select: { followers: true, posts: true },
                },
              },
            },
            reviewedBy: {
              select: { id: true, username: true, name: true },
            },
          },
        }),
        prisma.verificationRequest.count({ where: { status: "PENDING" } }),
        prisma.verificationRequest.count({ where: { status: "APPROVED" } }),
        prisma.verificationRequest.count({ where: { status: "REJECTED" } }),
      ]);

    const requests: VerificationRequestDTO[] = await Promise.all(
      rows.map(async (row) => {
        const [photos, avatarUrl] = await Promise.all([
          Promise.all(
            row.photoKeys.map(async (key) => ({
              key,
              url: await getPresignedReadUrl(key).catch(() => ""),
            }))
          ),
          resolveStoredMediaUrl(row.user.avatarUrl, row.user.avatarKey),
        ]);

        return {
          id: row.id,
          userId: row.userId,
          fullName: row.fullName,
          dateOfBirth: row.dateOfBirth,
          photos,
          status: row.status,
          adminNote: row.adminNote,
          reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
          user: {
            id: row.user.id,
            username: row.user.username,
            name: row.user.name,
            email: row.user.email,
            avatarUrl,
            isVerified: Boolean(row.user.isVerified),
            createdAt: row.user.createdAt.toISOString(),
            followersCount: row.user._count.followers,
            postsCount: row.user._count.posts,
          },
          reviewedBy: row.reviewedBy
            ? {
                id: row.reviewedBy.id,
                username: row.reviewedBy.username,
                name: row.reviewedBy.name,
              }
            : null,
        };
      })
    );

    return NextResponse.json(
      {
        counts: {
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
          total: pendingCount + approvedCount + rejectedCount,
        },
        requests,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/admin/verifications]", err);
    return NextResponse.json(
      { error: "Failed to load verification requests." },
      { status: 500 }
    );
  }
}
