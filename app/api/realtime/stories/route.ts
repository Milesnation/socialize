import { NextResponse } from "next/server";
import { liveStoriesQuery, realtime } from "@/lib/realtime/server";

export async function POST() {
  try {
    const sealed = await realtime.seal({ query: liveStoriesQuery() });
    return NextResponse.json(sealed, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[POST /api/realtime/stories]", err);
    return NextResponse.json(
      { error: "Failed to seal live stories query." },
      { status: 500 }
    );
  }
}
