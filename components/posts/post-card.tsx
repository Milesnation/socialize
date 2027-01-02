"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Bookmark,
  Clock,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Repeat2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Badge } from "@/components/ui/badge";
import { EditCountdownBadge } from "@/components/ui/edit-countdown";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PostImageGrid } from "@/components/posts/post-image-grid";
import { useSocialStore } from "@/components/providers/social-store";
import { useNow } from "@/lib/hooks/use-now";
import { isWithinEditWindow } from "@/lib/domain/edit-window";
import { formatCompactNumber, formatPostTimestamp } from "@/lib/format";
import type { PostDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

const EditPostDialog = dynamic(
  () =>
    import("@/components/posts/edit-post-dialog").then(
      (m) => m.EditPostDialog
    ),
  { ssr: false }
);

interface PostCardProps {
  post: PostDTO;
  isDetailView?: boolean;
  priority?: boolean;
  deferRender?: boolean;
}

export const PostCard = React.memo(function PostCard({
  post,
  isDetailView = false,
  priority = false,
  deferRender = false,
}: PostCardProps) {
  const {
    currentUser,
    getUserById,
    toggleLike,
    toggleRepost,
    toggleBookmark,
    toggleFollow,
    deletePost,
  } = useSocialStore();
  const nowMs = useNow(60_000);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isOwner = currentUser?.id === post.authorId;
  const canEdit = isOwner && isWithinEditWindow(post.createdAt, new Date(nowMs));

  const authorProfile = getUserById(post.authorId);
  const showMobileFollowChip = !isOwner && authorProfile && !isDetailView;

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard?.writeText(
        `${window.location.origin}/post/${post.id}`
      );
      toast.success("Post link copied.");
    }
  };

  return (
    <>
      <article
        className={cn(
          "surface-card p-4 sm:p-5 transition-colors",
          deferRender && "feed-card-cv"
        )}
      >
        {/* Optional Repost attribution row */}
        {post.repostedBy && (
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Repeat2 className="size-3.5 text-emerald-500" />
            <Link
              href={`/profile/${post.repostedBy.username}`}
              className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            >
              <span>{post.repostedBy.name}</span>
              <VerifiedBadge
                verified={post.repostedBy.isVerified}
                size="xs"
              />
              <span>reposted</span>
            </Link>
          </div>
        )}

        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={`/profile/${post.author.username}`}
              className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
            >
              <UserAvatar
                src={post.author.avatarUrl}
                name={post.author.name}
                size="md"
              />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <Link
                  href={`/profile/${post.author.username}`}
                  className="inline-flex min-w-0 items-center gap-1 text-[15px] font-bold text-foreground hover:text-primary transition-colors"
                >
                  <span className="truncate">{post.author.name}</span>
                  <VerifiedBadge
                    verified={
                      post.author.isVerified ?? authorProfile?.isVerified
                    }
                    size="sm"
                  />
                </Link>
                <Link
                  href={`/profile/${post.author.username}`}
                  className="truncate text-xs text-muted-foreground hover:underline"
                >
                  @{post.author.username}
                </Link>
                {post.editedAt && (
                  <Badge
                    variant="secondary"
                    className="h-5 rounded-full px-2 text-[10px] font-medium text-muted-foreground"
                  >
                    Edited
                  </Badge>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <Link href={`/post/${post.id}`} className="hover:underline">
                  {formatPostTimestamp(post.createdAt, nowMs)}
                </Link>
                {post.author.location && (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin className="size-3 shrink-0" />
                    <span className="truncate max-w-[140px]">
                      {post.author.location}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right controls: Mobile quick Follow pill + Overflow menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            {showMobileFollowChip && authorProfile && (
              <button
                type="button"
                onClick={() => toggleFollow(authorProfile.id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors md:hidden",
                  authorProfile.isFollowing
                    ? "border-border bg-muted/70 text-muted-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                )}
              >
                {authorProfile.isFollowing
                  ? "Following"
                  : authorProfile.followsYou
                  ? "Follow back"
                  : "Follow"}
              </button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label="Post options"
                    className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  />
                }
              >
                <MoreHorizontal className="size-[18px]" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-xl p-1">
                {!isDetailView && (
                  <DropdownMenuItem
                    render={<Link href={`/post/${post.id}`} />}
                  >
                    <ExternalLink className="size-4" />
                    View post details
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={handleCopyLink}>
                  <Copy className="size-4" />
                  Copy link
                </DropdownMenuItem>

                {isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    {canEdit ? (
                      <DropdownMenuItem onClick={() => setEditOpen(true)}>
                        <Pencil className="size-4 text-primary" />
                        <div className="flex flex-1 items-center justify-between gap-2">
                          <span>Edit post</span>
                          <EditCountdownBadge createdAt={post.createdAt} />
                        </div>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem disabled>
                        <Clock className="size-4" />
                        Edit window closed (1h)
                      </DropdownMenuItem>
                    )}

                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="size-4" />
                      Delete post
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Body Content */}
        {post.content && (
          <div className="mt-3">
            {isDetailView ? (
              <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">
                {post.content}
              </p>
            ) : (
              <Link href={`/post/${post.id}`} className="block">
                <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed text-foreground/95">
                  {post.content}
                </p>
              </Link>
            )}
          </div>
        )}

        {/* Images (1 to 4 responsive grid + lightbox) */}
        <PostImageGrid
          images={post.images}
          priority={priority || isDetailView}
        />

        {/* Desktop Engagement Footer */}
        <div className="mt-4 hidden items-center justify-between border-t border-border/70 pt-3 sm:flex">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => toggleLike(post.id)}
              aria-pressed={post.viewerHasLiked}
              aria-label={post.viewerHasLiked ? "Unlike post" : "Like post"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
                post.viewerHasLiked
                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Heart
                className={cn(
                  "size-[17px] transition-transform active:scale-125",
                  post.viewerHasLiked && "fill-current"
                )}
              />
              <span className="tabular-nums">
                {formatCompactNumber(post.likesCount)}{" "}
                <span className="font-normal">Like</span>
              </span>
            </button>

            <Link
              href={`/post/${post.id}#comments`}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <MessageCircle className="size-[17px]" />
              <span className="tabular-nums">
                {formatCompactNumber(post.commentsCount)}{" "}
                <span className="font-normal">Comment</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => toggleRepost(post.id)}
              aria-pressed={post.viewerHasReposted}
              aria-label={post.viewerHasReposted ? "Undo repost" : "Repost"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
                post.viewerHasReposted
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Repeat2 className="size-[17px]" />
              <span className="tabular-nums">
                {formatCompactNumber(post.repostsCount)}{" "}
                <span className="font-normal">Repost</span>
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => toggleBookmark(post.id)}
            aria-pressed={post.viewerHasBookmarked}
            aria-label={
              post.viewerHasBookmarked ? "Remove bookmark" : "Bookmark post"
            }
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-xl transition-colors",
              post.viewerHasBookmarked
                ? "bg-accent text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Bookmark
              className={cn(
                "size-[17px]",
                post.viewerHasBookmarked && "fill-current"
              )}
            />
          </button>
        </div>

        {/* Mobile Pill Engagement Bar */}
        <div className="mt-3.5 flex items-center justify-between gap-2 pt-1 sm:hidden">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-full bg-muted/80 p-0.5">
              <button
                type="button"
                onClick={() => toggleLike(post.id)}
                aria-pressed={post.viewerHasLiked}
                aria-label={`${post.viewerHasLiked ? "Unlike" : "Like"} post (${post.likesCount})`}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors",
                  post.viewerHasLiked
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-foreground/85"
                )}
              >
                <Heart
                  className={cn(
                    "size-4",
                    post.viewerHasLiked && "fill-current"
                  )}
                />
                {formatCompactNumber(post.likesCount)}
              </button>
              <button
                type="button"
                onClick={() => toggleRepost(post.id)}
                aria-pressed={post.viewerHasReposted}
                aria-label={`${post.viewerHasReposted ? "Undo repost" : "Repost"} (${post.repostsCount})`}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors",
                  post.viewerHasReposted
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-foreground/85"
                )}
              >
                <Repeat2 className="size-4" />
                {formatCompactNumber(post.repostsCount)}
              </button>
            </div>

            <Link
              href={`/post/${post.id}#comments`}
              className="inline-flex items-center gap-1.5 rounded-full bg-muted/80 px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors active:scale-95"
            >
              <MessageCircle className="size-3.5" />
              <span>
                {post.commentsCount > 0
                  ? `${formatCompactNumber(post.commentsCount)} comments`
                  : "Comments here"}
              </span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => toggleBookmark(post.id)}
            aria-pressed={post.viewerHasBookmarked}
            aria-label={
              post.viewerHasBookmarked ? "Remove bookmark" : "Bookmark post"
            }
            className={cn(
              "inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted/80 transition-colors",
              post.viewerHasBookmarked
                ? "text-primary"
                : "text-muted-foreground"
            )}
          >
            <Bookmark
              className={cn(
                "size-4",
                post.viewerHasBookmarked && "fill-current"
              )}
            />
          </button>
        </div>
      </article>

      {/* Edit Post Modal (mounted lazily only when opened) */}
      {isOwner && editOpen && (
        <EditPostDialog
          post={post}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {/* Delete Confirmation Dialog (mounted only when opened) */}
      {deleteOpen && (
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent className="rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this post?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes your post, its comments, and all
                attached images. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  void deletePost(post.id);
                  setDeleteOpen(false);
                }}
                className="rounded-xl bg-destructive text-white hover:bg-destructive/90"
              >
                Delete Post
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
});
