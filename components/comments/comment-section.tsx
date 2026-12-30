"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Pencil, Send, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { useSocialStore } from "@/components/providers/social-store";
import {
  formatRemainingEditTime,
  getRemainingEditMs,
  isWithinEditWindow,
} from "@/lib/domain/edit-window";
import { formatPostTimestamp } from "@/lib/format";
import type { CommentDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

function CommentItem({
  comment,
  highlighted,
}: {
  comment: CommentDTO;
  highlighted: boolean;
}) {
  const { nowMs, currentUser, updateComment, deleteComment } = useSocialStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isOwner = currentUser?.id === comment.authorId;
  const nowDate = new Date(nowMs);
  const canEdit = isOwner && isWithinEditWindow(comment.createdAt, nowDate);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateComment(comment.id, draft);
    if (res.ok) setEditing(false);
  };

  return (
    <>
      <div
        id={`comment-${comment.id}`}
        className={cn(
          "flex gap-3 rounded-2xl p-3.5 transition-colors",
          highlighted
            ? "bg-accent/70 ring-2 ring-primary/60"
            : "bg-muted/45 hover:bg-muted/65"
        )}
      >
        <Link href={`/profile/${comment.author.username}`} className="shrink-0">
          <UserAvatar
            src={comment.author.avatarUrl}
            name={comment.author.name}
            size="sm"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Link
                href={`/profile/${comment.author.username}`}
                className="text-sm font-bold text-foreground hover:text-primary"
              >
                {comment.author.name}
              </Link>
              <span className="text-xs text-muted-foreground">
                @{comment.author.username}
              </span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">
                {formatPostTimestamp(comment.createdAt, nowMs)}
              </span>
              {comment.editedAt && (
                <Badge
                  variant="secondary"
                  className="h-4.5 rounded-full px-1.5 text-[10px] font-medium"
                >
                  Edited
                </Badge>
              )}
            </div>

            {isOwner && !editing && (
              <div className="flex items-center gap-1">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(comment.content);
                      setEditing(true);
                    }}
                    aria-label="Edit comment"
                    title={`Edit (${formatRemainingEditTime(
                      getRemainingEditMs(comment.createdAt, nowDate)
                    )})`}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-card hover:text-primary"
                  >
                    <Pencil className="size-3" />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  aria-label="Delete comment"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-card hover:text-destructive"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            )}
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="mt-2 flex flex-col gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={2}
                maxLength={310}
                className="w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                  <Clock className="size-3" />
                  {formatRemainingEditTime(getRemainingEditMs(comment.createdAt, nowDate))}
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "text-[11px] tabular-nums",
                      draft.length > 300
                        ? "text-destructive"
                        : "text-muted-foreground"
                    )}
                  >
                    {draft.length}/300
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="xs"
                    disabled={!draft.trim() || draft.length > 300}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </form>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/95">
              {comment.content}
            </p>
          )}
        </div>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
            <AlertDialogDescription>
              Your comment will be permanently removed from this post.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                deleteComment(comment.id);
                setDeleteOpen(false);
              }}
              className="rounded-xl bg-destructive text-white hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function CommentSection({ postId }: { postId: string }) {
  const {
    currentUser,
    isAuthenticated,
    getCommentsForPost,
    addComment,
    requireAuth,
  } = useSocialStore();
  const [content, setContent] = useState("");
  const [highlightedId, setHighlightedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const hash = window.location.hash;
    return hash.startsWith("#comment-") ? hash.replace("#comment-", "") : null;
  });

  const postComments = getCommentsForPost(postId);

  useEffect(() => {
    if (!highlightedId) return;
    const el = document.getElementById(`comment-${highlightedId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const timer = setTimeout(() => setHighlightedId(null), 4000);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuth("post a comment")) return;
    const created = await addComment(postId, content);
    if (created) setContent("");
  };

  return (
    <section id="comments" className="surface-card p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-foreground tabular-nums">
          Comments ({postComments.length})
        </h2>
        <span className="text-xs text-muted-foreground">
          Editable for 1 hour · Deletable anytime
        </span>
      </div>

      {/* Add Comment Form */}
      <form onSubmit={handleSubmit} className="mb-5 flex items-start gap-3">
        <UserAvatar
          src={currentUser?.avatarUrl}
          name={currentUser?.name ?? "Guest"}
          size="sm"
          className="mt-1"
        />
        <div className="flex-1">
          <div className="flex items-center gap-2 rounded-2xl border border-border/80 bg-muted/50 px-3.5 py-2 focus-within:border-primary/45 focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/15">
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onFocus={() => {
                if (!isAuthenticated) requireAuth("post a comment");
              }}
              placeholder={
                isAuthenticated
                  ? "Write a thoughtful comment..."
                  : "Sign in to join the discussion..."
              }
              maxLength={310}
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <Button
              type="submit"
              size="icon-sm"
              disabled={!content.trim() || content.length > 300}
              aria-label="Send comment"
              className="size-8 shrink-0 rounded-full"
            >
              <Send className="size-3.5" />
            </Button>
          </div>
          {content.length > 0 && (
            <p
              className={cn(
                "mt-1 text-right text-[11px] tabular-nums",
                content.length > 300
                  ? "font-semibold text-destructive"
                  : "text-muted-foreground"
              )}
            >
              {content.length}/300
            </p>
          )}
        </div>
      </form>

      {/* Comment list */}
      {postComments.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {postComments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              highlighted={highlightedId === comment.id}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border py-8 text-center">
          <p className="text-sm font-medium text-foreground">No comments yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Start the conversation by adding the first reply.
          </p>
        </div>
      )}
    </section>
  );
}
