"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PostCard } from "@/components/posts/post-card";
import { CommentSection } from "@/components/comments/comment-section";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import { cn } from "@/lib/utils";

function PostDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { posts } = useSocialStore();

  const post = posts.find((p) => p.id === params.id);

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
      <CommentSection postId={post.id} />
    </div>
  );
}

export default function PostDetailPage() {
  return (
    <Suspense fallback={<div className="surface-card h-80 animate-pulse" />}>
      <PostDetailInner />
    </Suspense>
  );
}
