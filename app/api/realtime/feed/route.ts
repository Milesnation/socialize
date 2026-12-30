import { NextResponse } from "next/server";
import { liveGlobalFeedQuery, realtime } from "@/lib/realtime/server";

export async function POST() {
  try {
    const sealed = await realtime.seal({ query: liveGlobalFeedQuery() });
    return NextResponse.json(sealed, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[POST /api/realtime/feed]", err);
    return NextResponse.json(
      { error: "Failed to seal live feed query." },
      { status: 500 }
    );
  }
}
