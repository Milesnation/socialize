import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { liveUserCallsQuery, realtime } from "@/lib/realtime/server";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sealed = await realtime.seal({ query: liveUserCallsQuery(user.id) });
    return NextResponse.json(sealed, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[POST /api/realtime/calls]", err);
    return NextResponse.json(
      { error: "Failed to seal live calls query." },
      { status: 500 }
    );
  }
}
