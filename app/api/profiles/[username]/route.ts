import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { loadProfileWithPosts } from "@/lib/queries/entities";

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  await connection();
  try {
    const { username: rawUsername } = await context.params;
    const cleanedUsername = safeDecode(rawUsername).trim();
    if (!cleanedUsername) {
      return NextResponse.json({ error: "Invalid username." }, { status: 400 });
    }

    const viewer = await getSessionUser();
    const result = await loadProfileWithPosts(cleanedUsername, viewer?.id ?? null);
    if (!result) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[GET /api/profiles/[username]]", err);
    return NextResponse.json(
      { error: "Failed to load profile." },
      { status: 500 }
    );
  }
}
