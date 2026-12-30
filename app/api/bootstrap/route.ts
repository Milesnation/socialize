import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { loadBootstrapData } from "@/lib/queries/bootstrap";

export async function GET() {
  await connection();
  try {
    const viewer = await getSessionUser();
    const payload = await loadBootstrapData(viewer?.id ?? null);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[GET /api/bootstrap]", err);
    return NextResponse.json(
      { error: "Failed to load application data." },
      { status: 500 }
    );
  }
}
