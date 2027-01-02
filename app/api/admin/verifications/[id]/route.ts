import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminUser } from "@/lib/auth/admin";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const reviewSchema = z.object({
  action: z.enum(["approve", "reject", "revoke"]),
  adminNote: z.string().trim().max(300).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = reviewSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
      { status: 400 }
    );
  }

  const existing = await prisma.verificationRequest.findUnique({
    where: { id },
    select: { id: true, userId: true, status: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Verification request not found." },
      { status: 404 }
    );
  }

  const now = new Date();
  const note = parsed.data.adminNote || null;

  try {
    if (parsed.data.action === "approve") {
      await prisma.$transaction([
        prisma.verificationRequest.update({
          where: { id },
          data: {
            status: "APPROVED",
            adminNote: note,
            reviewedById: admin.id,
            reviewedAt: now,
          },
        }),
        prisma.user.update({
          where: { id: existing.userId },
          data: {
            isVerified: true,
            verifiedAt: now,
          },
        }),
      ]);

      revalidateTag("public-bootstrap", "max");
      return NextResponse.json({
        id,
        userId: existing.userId,
        status: "APPROVED",
        isVerified: true,
        reviewedAt: now.toISOString(),
        adminNote: note,
      });
    }

    if (parsed.data.action === "revoke") {
      await prisma.$transaction([
        prisma.verificationRequest.update({
          where: { id },
          data: {
            status: "REJECTED",
            adminNote: note ?? "Verification revoked by admin.",
            reviewedById: admin.id,
            reviewedAt: now,
          },
        }),
        prisma.user.update({
          where: { id: existing.userId },
          data: {
            isVerified: false,
            verifiedAt: null,
          },
        }),
      ]);

      revalidateTag("public-bootstrap", "max");
      return NextResponse.json({
        id,
        userId: existing.userId,
        status: "REJECTED",
        isVerified: false,
        reviewedAt: now.toISOString(),
        adminNote: note ?? "Verification revoked by admin.",
      });
    }

    // reject
    await prisma.verificationRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        adminNote: note,
        reviewedById: admin.id,
        reviewedAt: now,
      },
    });

    return NextResponse.json({
      id,
      userId: existing.userId,
      status: "REJECTED",
      isVerified: false,
      reviewedAt: now.toISOString(),
      adminNote: note,
    });
  } catch (err) {
    console.error("[PATCH /api/admin/verifications/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update verification request." },
      { status: 500 }
    );
  }
}
