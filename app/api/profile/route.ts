import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { normalizeUsername, validateUsername } from "@/lib/domain/username";
import { prisma } from "@/lib/prisma";
import {
  isOwnedStorageKey,
  isSafeExternalUrl,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { deleteObject, resolveStoredMediaUrl } from "@/lib/storage";

const profileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  username: z.string().trim().min(3).max(30),
  bio: z.string().max(200).optional().default(""),
  location: z.string().max(60).optional().default(""),
  website: z.string().max(200).optional().default(""),
  avatarUrl: z.string().nullable().optional(),
  avatarKey: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  bannerKey: z.string().nullable().optional(),
});

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = profileSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const cleanedUsername = normalizeUsername(parsed.data.username);
  const usernameCheck = validateUsername(cleanedUsername);
  if (!usernameCheck.valid) {
    return NextResponse.json({ error: usernameCheck.error }, { status: 400 });
  }

  const website = parsed.data.website.trim();
  if (website && !isSafeExternalUrl(website)) {
    return NextResponse.json(
      { error: "Website must be a valid http:// or https:// URL." },
      { status: 400 }
    );
  }

  if (
    !isSafeMediaUrl(parsed.data.avatarUrl) ||
    !isSafeMediaUrl(parsed.data.bannerUrl)
  ) {
    return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
  }

  if (
    parsed.data.avatarKey &&
    parsed.data.avatarKey !== user.avatarKey &&
    !isOwnedStorageKey(parsed.data.avatarKey, user.id, {
      allowedFolders: ["avatars"],
    })
  ) {
    return NextResponse.json({ error: "Invalid avatar key." }, { status: 403 });
  }

  if (
    parsed.data.bannerKey &&
    parsed.data.bannerKey !== user.bannerKey &&
    !isOwnedStorageKey(parsed.data.bannerKey, user.id, {
      allowedFolders: ["banners"],
    })
  ) {
    return NextResponse.json({ error: "Invalid banner key." }, { status: 403 });
  }

  if (cleanedUsername !== user.username) {
    const taken = await prisma.user.findUnique({
      where: { username: cleanedUsername },
      select: { id: true },
    });
    if (taken && taken.id !== user.id) {
      return NextResponse.json(
        { error: "That username is already taken." },
        { status: 409 }
      );
    }
  }

  const oldAvatarKey =
    parsed.data.avatarKey && user.avatarKey && parsed.data.avatarKey !== user.avatarKey
      ? user.avatarKey
      : null;
  const oldBannerKey =
    parsed.data.bannerKey && user.bannerKey && parsed.data.bannerKey !== user.bannerKey
      ? user.bannerKey
      : null;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      name: parsed.data.name,
      username: cleanedUsername,
      bio: parsed.data.bio.trim() || null,
      location: parsed.data.location.trim() || null,
      website: website || null,
      ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
      ...(parsed.data.avatarKey !== undefined ? { avatarKey: parsed.data.avatarKey } : {}),
      ...(parsed.data.bannerUrl !== undefined ? { bannerUrl: parsed.data.bannerUrl } : {}),
      ...(parsed.data.bannerKey !== undefined ? { bannerKey: parsed.data.bannerKey } : {}),
    },
  });

  if (oldAvatarKey) await deleteObject(oldAvatarKey);
  if (oldBannerKey) await deleteObject(oldBannerKey);
  revalidateTag("public-bootstrap", "max");

  return NextResponse.json({
    user: {
      id: updated.id,
      username: updated.username,
      name: updated.name,
      bio: updated.bio,
      location: updated.location,
      website: updated.website,
      avatarUrl: await resolveStoredMediaUrl(updated.avatarUrl, updated.avatarKey),
      bannerUrl: await resolveStoredMediaUrl(updated.bannerUrl, updated.bannerKey),
    },
  });
}
