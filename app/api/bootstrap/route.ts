import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import {
  loadBootstrapData,
  loadCachedPublicBootstrap,
} from "@/lib/queries/bootstrap";

export async function GET() {
  await connection();
  try {
    const viewer = await getSessionUser();
    const payload = viewer
      ? await loadBootstrapData(viewer.id)
      : await loadCachedPublicBootstrap();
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
