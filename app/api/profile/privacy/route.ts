import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { pgPool } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const privacySchema = z
  .object({
    hideFollowers: z.boolean().optional(),
    hideFollowing: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.hideFollowers !== undefined || data.hideFollowing !== undefined,
    { message: "At least one privacy setting must be provided." }
  );

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = privacySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid privacy settings." },
      { status: 400 }
    );
  }

  const result = await pgPool.query<{
    hideFollowers: boolean;
    hideFollowing: boolean;
  }>(
    `
      UPDATE "User"
      SET
        "hideFollowers" = COALESCE($2, "hideFollowers"),
        "hideFollowing" = COALESCE($3, "hideFollowing"),
        "updatedAt" = NOW()
      WHERE "id" = $1
      RETURNING "hideFollowers", "hideFollowing"
    `,
    [
      user.id,
      parsed.data.hideFollowers ?? null,
      parsed.data.hideFollowing ?? null,
    ]
  );

  const updated = result.rows[0];
  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  return NextResponse.json(updated);
}
