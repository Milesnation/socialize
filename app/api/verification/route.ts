import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isOwnedStorageKey, readJsonBody } from "@/lib/security";
import { getPresignedReadUrl } from "@/lib/storage";
import type { VerificationRequestDTO } from "@/lib/types";

const DOB_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDob(dob: string): { valid: boolean; error?: string } {
  if (!DOB_REGEX.test(dob)) {
    return { valid: false, error: "Date of birth must be in YYYY-MM-DD format." };
  }
  const [y, m, d] = dob.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return { valid: false, error: "Please enter a valid calendar date." };
  }
  const now = new Date();
  if (y < 1900) {
    return { valid: false, error: "Please enter a realistic date of birth." };
  }
  if (parsed.getTime() > now.getTime()) {
    return { valid: false, error: "Date of birth cannot be in the future." };
  }
  // Enforce minimum age of 13 years
  const minCutoff = new Date(
    Date.UTC(now.getUTCFullYear() - 13, now.getUTCMonth(), now.getUTCDate())
  );
  if (parsed.getTime() > minCutoff.getTime()) {
    return {
      valid: false,
      error: "You must be at least 13 years old to apply for verification.",
    };
  }
  return { valid: true };
}

const applySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(100, "Full name must be 100 characters or fewer."),
  dateOfBirth: z.string().trim().min(10).max(10),
  photoKeys: z
    .array(z.string().min(1))
    .min(1, "Please upload at least one picture.")
    .max(3, "You can upload up to 3 pictures."),
});

async function resolveRequestPhotos(
  keys: string[]
): Promise<Array<{ key: string; url: string }>> {
  return Promise.all(
    keys.map(async (key) => ({
      key,
      url: await getPresignedReadUrl(key).catch(() => ""),
    }))
  );
}

export async function GET() {
  await connection();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const latest = await prisma.verificationRequest.findFirst({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }],
    });

    const latestRequest: VerificationRequestDTO | null = latest
      ? {
          id: latest.id,
          userId: latest.userId,
          fullName: latest.fullName,
          dateOfBirth: latest.dateOfBirth,
          photos: await resolveRequestPhotos(latest.photoKeys),
          status: latest.status,
          adminNote: latest.adminNote,
          reviewedAt: latest.reviewedAt ? latest.reviewedAt.toISOString() : null,
          createdAt: latest.createdAt.toISOString(),
        }
      : null;

    return NextResponse.json(
      {
        isVerified: Boolean(user.isVerified),
        verifiedAt: user.verifiedAt ? user.verifiedAt.toISOString() : null,
        latestRequest,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/verification]", err);
    return NextResponse.json(
      { error: "Failed to load verification status." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (user.isVerified) {
    return NextResponse.json(
      { error: "Your account is already verified." },
      { status: 400 }
    );
  }

  const parsed = applySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Invalid verification application.",
      },
      { status: 400 }
    );
  }

  const dobCheck = isValidDob(parsed.data.dateOfBirth);
  if (!dobCheck.valid) {
    return NextResponse.json({ error: dobCheck.error }, { status: 400 });
  }

  const uniqueKeys = Array.from(new Set(parsed.data.photoKeys));
  for (const key of uniqueKeys) {
    if (
      !isOwnedStorageKey(key, user.id, {
        allowedFolders: ["verifications"],
      })
    ) {
      return NextResponse.json(
        { error: "Invalid verification photo key." },
        { status: 403 }
      );
    }
  }

  const existingPending = await prisma.verificationRequest.findFirst({
    where: { userId: user.id, status: "PENDING" },
    select: { id: true },
  });
  if (existingPending) {
    return NextResponse.json(
      {
        error:
          "You already have a verification application under review. Please wait for an admin decision.",
      },
      { status: 409 }
    );
  }

  try {
    const created = await prisma.verificationRequest.create({
      data: {
        userId: user.id,
        fullName: parsed.data.fullName,
        dateOfBirth: parsed.data.dateOfBirth,
        photoKeys: uniqueKeys,
        status: "PENDING",
      },
    });

    const dto: VerificationRequestDTO = {
      id: created.id,
      userId: created.userId,
      fullName: created.fullName,
      dateOfBirth: created.dateOfBirth,
      photos: await resolveRequestPhotos(created.photoKeys),
      status: created.status,
      adminNote: created.adminNote,
      reviewedAt: null,
      createdAt: created.createdAt.toISOString(),
    };

    return NextResponse.json({ request: dto }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/verification]", err);
    return NextResponse.json(
      { error: "Failed to submit verification application." },
      { status: 500 }
    );
  }
}
