"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PostCard } from "@/components/posts/post-card";
import { CommentSection } from "@/components/comments/comment-section";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import type { CommentDTO, PostDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PostDetailViewProps {
  postId: string;
  initialPost: PostDTO | null;
  initialComments: CommentDTO[];
}

export function PostDetailView({
  postId,
  initialPost,
  initialComments,
}: PostDetailViewProps) {
  const router = useRouter();
  const { posts, upsertPost, replacePostComments } = useSocialStore();
  const [fallbackLoaded, setFallbackLoaded] = useState(Boolean(initialPost));
  const [fallbackPost, setFallbackPost] = useState<PostDTO | null>(initialPost);

  // Sync SSR post & comments into the client store once
  useEffect(() => {
    if (initialPost) {
      upsertPost(initialPost);
      replacePostComments(initialPost.id, initialComments);
    }
  }, [initialComments, initialPost, replacePostComments, upsertPost]);

  const storePost = posts.find((p) => p.id === postId) ?? null;

  // Client-side fallback if SSR returned null or client navigated before store had this post
  useEffect(() => {
    if (initialPost || storePost) return;
    let cancelled = false;
    const controller = new AbortController();

    async function loadFallback() {
      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          post?: PostDTO;
          comments?: CommentDTO[];
        };
        if (cancelled) return;
        if (data.post) {
          setFallbackPost(data.post);
          upsertPost(data.post);
          if (Array.isArray(data.comments)) {
            replacePostComments(data.post.id, data.comments);
          }
        }
      } catch {
        // ignore abort or transient network error
      } finally {
        if (!cancelled) setFallbackLoaded(true);
      }
    }

    void loadFallback();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialPost, postId, replacePostComments, storePost, upsertPost]);

  const post = storePost ?? fallbackPost;

  if (!post && !fallbackLoaded) {
    return <div className="surface-card h-80 animate-pulse" />;
  }

  if (!post) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <h1 className="text-lg font-bold text-foreground">Post not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This post may have been deleted by its author.
        </p>
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "mt-5 rounded-full px-5"
          )}
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="rounded-full"
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>
        <span className="text-sm font-semibold text-foreground">Post</span>
      </div>

      <PostCard post={post} isDetailView />
      <CommentSection postId={post.id} initialComments={initialComments} />
    </div>
  );
}
