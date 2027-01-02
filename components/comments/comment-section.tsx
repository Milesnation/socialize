"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Pencil,
  Reply,
  Send,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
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
import { useNow } from "@/lib/hooks/use-now";
import {
  formatRemainingEditTime,
  getRemainingEditMs,
  isWithinEditWindow,
} from "@/lib/domain/edit-window";
import { formatPostTimestamp } from "@/lib/format";
import type { CommentDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

const QUICK_COMMENT_EMOJIS = ["❤️", "👍", "😂", "🔥", "😮", "👏"];

function CommentItem({
  comment,
  highlighted,
  isReply = false,
  onStartReply,
}: {
  comment: CommentDTO;
  highlighted: boolean;
  isReply?: boolean;
  onStartReply: (target: CommentDTO) => void;
}) {
  const {
    currentUser,
    updateComment,
    deleteComment,
    toggleCommentReaction,
  } = useSocialStore();
  const nowMs = useNow(60_000);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const isOwner = currentUser?.id === comment.authorId;
  const nowDate = new Date(nowMs);
  const canEdit = isOwner && isWithinEditWindow(comment.createdAt, nowDate);
  const reactions = comment.reactions ?? [];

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
          "flex gap-2.5 rounded-2xl transition-colors",
          isReply ? "p-3" : "p-3.5",
          highlighted
            ? "bg-accent/70 ring-2 ring-primary/60"
            : "bg-muted/45 hover:bg-muted/65"
        )}
      >
        <Link href={`/profile/${comment.author.username}`} className="shrink-0">
          <UserAvatar
            src={comment.author.avatarUrl}
            name={comment.author.name}
            size={isReply ? "xs" : "sm"}
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Link
                href={`/profile/${comment.author.username}`}
                className="inline-flex items-center gap-1 text-sm font-bold text-foreground hover:text-primary"
              >
                <span>{comment.author.name}</span>
                <VerifiedBadge verified={comment.author.isVerified} size="xs" />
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
                  {formatRemainingEditTime(
                    getRemainingEditMs(comment.createdAt, nowDate)
                  )}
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
            <>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/95">
                {comment.content}
              </p>

              {/* Reactions & Reply Controls */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {reactions.map((r) => {
                  const mine = Boolean(
                    currentUser && r.userIds.includes(currentUser.id)
                  );
                  return (
                    <button
                      key={r.emoji}
                      type="button"
                      onClick={() => void toggleCommentReaction(comment.id, r.emoji)}
                      aria-pressed={mine}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums transition-colors",
                        mine
                          ? "bg-primary/15 text-primary ring-1 ring-primary/35"
                          : "bg-card/85 text-foreground/85 ring-1 ring-border/70 hover:bg-card"
                      )}
                    >
                      <span>{r.emoji}</span>
                      <span className="text-[11px]">{r.userIds.length}</span>
                    </button>
                  );
                })}

                <div className="relative flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPickerOpen((o) => !o)}
                    aria-label="React to comment"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors",
                      pickerOpen
                        ? "bg-accent text-primary"
                        : "text-muted-foreground hover:bg-card hover:text-foreground"
                    )}
                  >
                    <SmilePlus className="size-3.5" />
                    <span>React</span>
                  </button>

                  {pickerOpen && (
                    <div className="inline-flex items-center gap-0.5 rounded-full border border-border bg-card px-1.5 py-0.5 shadow-md">
                      {QUICK_COMMENT_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            void toggleCommentReaction(comment.id, emoji);
                            setPickerOpen(false);
                          }}
                          className="inline-flex size-6 items-center justify-center rounded-full text-sm transition-transform hover:scale-120 hover:bg-muted"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onStartReply(comment)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-primary"
                  >
                    <Reply className="size-3.5" />
                    <span>Reply</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {deleteOpen && (
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent className="rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
              <AlertDialogDescription>
                {isReply
                  ? "Your reply will be permanently removed."
                  : "Your comment and any replies under it will be permanently removed."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  void deleteComment(comment.id);
                  setDeleteOpen(false);
                }}
                className="rounded-xl bg-destructive text-white hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

export function CommentSection({
  postId,
  initialComments,
}: {
  postId: string;
  initialComments?: CommentDTO[];
}) {
  const {
    currentUser,
    isAuthenticated,
    getCommentsForPost,
    replacePostComments,
    addComment,
    requireAuth,
  } = useSocialStore();
  const [content, setContent] = useState("");
  const [replyingTo, setReplyingTo] = useState<{
    sessionId: number;
    threadParentId: string;
    targetCommentId: string;
    targetUsername: string;
    targetName: string;
  } | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingSessionId, setSubmittingSessionId] = useState<number | null>(
    null
  );
  const nextReplySessionIdRef = useRef(1);
  const activeReplySessionIdRef = useRef<number | null>(null);

  const [highlightedId, setHighlightedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const hash = window.location.hash;
    return hash.startsWith("#comment-") ? hash.replace("#comment-", "") : null;
  });

  // Load comments on demand when navigated to without SSR initialComments
  useEffect(() => {
    if (initialComments !== undefined) return;
    const controller = new AbortController();
    fetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json()) as { comments?: CommentDTO[] };
        if (Array.isArray(data.comments) && !controller.signal.aborted) {
          replacePostComments(postId, data.comments);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [initialComments, postId, replacePostComments]);

  const storeComments = getCommentsForPost(postId);
  const postComments = useMemo(
    () => (storeComments.length > 0 ? storeComments : (initialComments ?? [])),
    [initialComments, storeComments]
  );

  const { topLevelComments, repliesByParent } = useMemo(() => {
    const byId = new Set(postComments.map((c) => c.id));
    const topLevel: CommentDTO[] = [];
    const replies = new Map<string, CommentDTO[]>();

    for (const c of postComments) {
      if (c.parentId && byId.has(c.parentId)) {
        const list = replies.get(c.parentId) ?? [];
        list.push(c);
        replies.set(c.parentId, list);
      } else {
        topLevel.push(c);
      }
    }
    return { topLevelComments: topLevel, repliesByParent: replies };
  }, [postComments]);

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

  const handleStartReply = (target: CommentDTO) => {
    if (!requireAuth("reply to comments")) return;
    const sessionId = nextReplySessionIdRef.current++;
    activeReplySessionIdRef.current = sessionId;
    const threadParentId = target.parentId ?? target.id;
    const mention =
      target.parentId && target.authorId !== currentUser?.id
        ? `@${target.author.username} `
        : "";
    setReplyingTo({
      sessionId,
      threadParentId,
      targetCommentId: target.id,
      targetUsername: target.author.username,
      targetName: target.author.name,
    });
    setReplyDraft(mention);
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingTo || !replyDraft.trim() || replyDraft.length > 300) return;
    if (submittingSessionId === replyingTo.sessionId) return;
    if (!requireAuth("reply to comments")) return;

    const submittedSessionId = replyingTo.sessionId;
    const submittedTargetId = replyingTo.targetCommentId;
    const submittedDraft = replyDraft;

    setSubmittingSessionId(submittedSessionId);
    try {
      const created = await addComment(
        postId,
        submittedDraft,
        submittedTargetId
      );
      if (created && activeReplySessionIdRef.current === submittedSessionId) {
        activeReplySessionIdRef.current = null;
        setReplyDraft((prev) => (prev === submittedDraft ? "" : prev));
        setReplyingTo((prev) =>
          prev?.sessionId === submittedSessionId ? null : prev
        );
      }
    } finally {
      setSubmittingSessionId((prev) =>
        prev === submittedSessionId ? null : prev
      );
    }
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

      {/* Add Top-Level Comment Form */}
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

      {/* Comment threads */}
      {topLevelComments.length > 0 ? (
        <div className="flex flex-col gap-3">
          {topLevelComments.map((comment) => {
            const replies = repliesByParent.get(comment.id) ?? [];
            const isReplyingHere = replyingTo?.threadParentId === comment.id;

            return (
              <div key={comment.id} className="flex flex-col gap-2">
                <CommentItem
                  comment={comment}
                  highlighted={highlightedId === comment.id}
                  onStartReply={handleStartReply}
                />

                {(replies.length > 0 || isReplyingHere) && (
                  <div className="ml-5 flex flex-col gap-2 border-l-2 border-border/75 pl-3 sm:ml-8">
                    {replies.map((reply) => (
                      <CommentItem
                        key={reply.id}
                        comment={reply}
                        highlighted={highlightedId === reply.id}
                        isReply
                        onStartReply={handleStartReply}
                      />
                    ))}

                    {isReplyingHere && replyingTo && (
                      <form
                        onSubmit={handleReplySubmit}
                        className="flex flex-col gap-1.5 rounded-2xl border border-primary/30 bg-card p-2.5 shadow-2xs"
                      >
                        <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
                          <span>
                            Replying to{" "}
                            <strong className="text-foreground">
                              @{replyingTo.targetUsername}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              activeReplySessionIdRef.current = null;
                              setReplyingTo(null);
                              setReplyDraft("");
                            }}
                            aria-label="Cancel reply"
                            className="inline-flex size-5 items-center justify-center rounded-full hover:bg-muted hover:text-foreground"
                          >
                            <X className="size-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder={`Reply to ${replyingTo.targetName.split(" ")[0]}...`}
                            maxLength={310}
                            className="h-9 min-w-0 flex-1 rounded-xl bg-muted/55 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:bg-muted/30 focus:outline-none focus:ring-2 focus:ring-primary/20"
                          />
                          <Button
                            type="submit"
                            size="icon-sm"
                            disabled={
                              submittingSessionId === replyingTo.sessionId ||
                              !replyDraft.trim() ||
                              replyDraft.length > 300
                            }
                            aria-label="Send reply"
                            className="size-8 shrink-0 rounded-full"
                          >
                            <Send className="size-3.5" />
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })}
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
