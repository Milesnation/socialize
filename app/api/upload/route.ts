import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import {
  isOwnedStorageKey,
  isValidUploadFolder,
  verifyImageMagicBytes,
} from "@/lib/security";
import { deleteObject, uploadObject } from "@/lib/storage";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
]);

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

function extFromMime(mime: string): string {
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  switch (base) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "audio/webm":
      return "webm";
    case "audio/mp4":
      return "m4a";
    case "audio/ogg":
      return "ogg";
    case "audio/mpeg":
      return "mp3";
    case "audio/wav":
      return "wav";
    default:
      return "bin";
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawFolder = String(formData.get("folder") || "posts")
      .trim()
      .toLowerCase();

    if (!isValidUploadFolder(rawFolder)) {
      return NextResponse.json(
        { error: "Invalid upload folder." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file field." }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "File cannot be empty." }, { status: 400 });
    }

    const baseMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
    const isImage = ALLOWED_IMAGE_TYPES.has(baseMime);
    const isAudio = ALLOWED_AUDIO_TYPES.has(baseMime);

    if (!isImage && !isAudio) {
      return NextResponse.json(
        { error: "Unsupported file type." },
        { status: 400 }
      );
    }

    if (rawFolder === "voice" && !isAudio) {
      return NextResponse.json(
        { error: "Voice notes must be audio files." },
        { status: 400 }
      );
    }
    if (rawFolder !== "voice" && !isImage) {
      return NextResponse.json(
        { error: "Only image uploads are allowed here." },
        { status: 400 }
      );
    }

    const maxBytes = isAudio ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: isAudio
            ? "Audio files must be 8 MB or smaller."
            : "Images must be 4 MB or smaller.",
        },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isImage && !verifyImageMagicBytes(bytes, baseMime)) {
      return NextResponse.json(
        { error: "File content does not match its declared image format." },
        { status: 400 }
      );
    }

    const ext = extFromMime(baseMime);
    const key = `${rawFolder}/${user.id}/${crypto.randomUUID()}.${ext}`;

    const uploaded = await uploadObject(key, bytes, baseMime);
    return NextResponse.json(uploaded, { status: 201 });
  } catch (err) {
    console.error("[POST /api/upload]", err);
    return NextResponse.json(
      { error: "Upload to Neon Object Storage failed." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");
  if (!key) {
    return NextResponse.json({ error: "Missing key parameter." }, { status: 400 });
  }

  // Only allow users to delete objects strictly matching their own userId prefix
  if (!isOwnedStorageKey(key, user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteObject(key);
  return NextResponse.json({ deleted: true, key });
}
