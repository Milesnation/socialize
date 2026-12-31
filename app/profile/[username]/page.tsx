import React, { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { loadProfileWithPosts } from "@/lib/queries/entities";
import { ProfileView } from "@/components/profile/profile-view";

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function ProfileLoader({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  await connection();
  const { username: rawUsername } = await params;
  const decodedUsername = safeDecode(rawUsername);
  const viewer = await getSessionUser().catch(() => null);
  const result = await loadProfileWithPosts(
    decodedUsername,
    viewer?.id ?? null
  ).catch(() => null);

  return (
    <ProfileView
      username={decodedUsername}
      initialProfile={result?.user ?? null}
      initialPosts={result?.posts ?? []}
    />
  );
}

export default function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  return (
    <Suspense fallback={<div className="surface-card h-96 animate-pulse" />}>
      <ProfileLoader params={params} />
    </Suspense>
  );
}
