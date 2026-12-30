import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { liveNotificationsQuery, realtime } from "@/lib/realtime/server";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sealed = await realtime.seal({
      query: liveNotificationsQuery(user.id),
    });
    return NextResponse.json(sealed, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[POST /api/realtime/notifications]", err);
    return NextResponse.json(
      { error: "Failed to seal live notifications query." },
      { status: 500 }
    );
  }
}
