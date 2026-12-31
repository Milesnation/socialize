import React, { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { loadCommentsForPost, loadPostById } from "@/lib/queries/entities";
import { PostDetailView } from "@/components/posts/post-detail-view";

async function PostDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const [{ id }, viewer] = await Promise.all([
    params,
    getSessionUser().catch(() => null),
  ]);

  const [post, comments] = await Promise.all([
    loadPostById(id, viewer?.id ?? null).catch(() => null),
    loadCommentsForPost(id).catch(() => []),
  ]);

  return (
    <PostDetailView
      postId={id}
      initialPost={post}
      initialComments={comments}
    />
  );
}

export default function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="surface-card h-80 animate-pulse" />}>
      <PostDetailLoader params={params} />
    </Suspense>
  );
}
