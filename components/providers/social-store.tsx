"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { isWithinEditWindow } from "@/lib/domain/edit-window";
import { normalizeUsername, validateUsername } from "@/lib/domain/username";
import { SSR_BASELINE_MS } from "@/lib/constants";
import type {
  ActiveSessionDevice,
  CommentDTO,
  ConversationDTO,
  MessageDTO,
  NotificationDTO,
  PostDTO,
  PostImageItem,
  UserProfile,
} from "@/lib/types";

interface CreatePostInput {
  content: string;
  images: Array<{ url: string; fileKey: string; alt?: string }>;
}

interface UpdatePostInput {
  postId: string;
  content: string;
  images: PostImageItem[];
}

interface UpdateProfileInput {
  name: string;
  username: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string | null;
  avatarKey?: string | null;
  bannerUrl: string | null;
  bannerKey?: string | null;
}

interface BootstrapResponse {
  currentUserId: string | null;
  users: UserProfile[];
  posts: PostDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  messages: MessageDTO[];
}

interface SocialStoreValue {
  nowMs: number;
  loading: boolean;
  users: UserProfile[];
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  posts: PostDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  setConversations: React.Dispatch<React.SetStateAction<ConversationDTO[]>>;
  messages: MessageDTO[];
  setMessages: React.Dispatch<React.SetStateAction<MessageDTO[]>>;
  unreadNotificationsCount: number;
  devices: ActiveSessionDevice[];
  suggestedUsers: UserProfile[];
  realtimeStatus: string;
  setRealtimeStatus: (status: string) => void;
  refreshBootstrap: () => Promise<void>;
  shuffleSuggestedUsers: () => void;
  composerOpen: boolean;
  setComposerOpen: (open: boolean) => void;
  authPromptOpen: boolean;
  setAuthPromptOpen: (open: boolean) => void;
  authPromptReason: string;
  requireAuth: (actionLabel?: string) => boolean;
  signOut: () => Promise<void>;
  createPost: (input: CreatePostInput) => Promise<PostDTO | null>;
  updatePost: (
    input: UpdatePostInput
  ) => Promise<{ ok: boolean; error?: string }>;
  deletePost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  toggleRepost: (postId: string) => Promise<void>;
  toggleBookmark: (postId: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<void>;
  addComment: (postId: string, content: string) => Promise<CommentDTO | null>;
  updateComment: (
    commentId: string,
    content: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteComment: (commentId: string) => Promise<void>;
  updateProfile: (
    input: UpdateProfileInput
  ) => Promise<{ ok: boolean; error?: string; username?: string }>;
  updateAccountEmail: (
    email: string
  ) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  getUserByUsername: (username: string) => UserProfile | undefined;
  getCommentsForPost: (postId: string) => CommentDTO[];
}

const SocialStoreContext = createContext<SocialStoreValue | null>(null);

export function SocialStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [nowMs, setNowMs] = useState<number>(SSR_BASELINE_MS);
  const [loading, setLoading] = useState<boolean>(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [devices, setDevices] = useState<ActiveSessionDevice[]>([]);
  const [suggestSeed, setSuggestSeed] = useState(0);
  const [realtimeStatus, setRealtimeStatus] = useState("connecting");
  const [composerOpen, setComposerOpen] = useState(false);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState(
    "join the conversation"
  );

  const fetchingRef = useRef(false);

  const refreshBootstrap = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as BootstrapResponse;
      setCurrentUserId(data.currentUserId);
      setUsers(data.users);
      setPosts(data.posts);
      setComments(data.comments);
      setNotifications(data.notifications);
      setConversations(data.conversations);
      setMessages(data.messages);
    } catch (err) {
      console.error("[refreshBootstrap]", err);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, []);

  // Load initial data from Lakebase Postgres + Neon Auth on mount
  useEffect(() => {
    let cancelled = false;
    fetch("/api/bootstrap", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<BootstrapResponse>) : null))
      .then((data) => {
        if (cancelled || !data) return;
        setCurrentUserId(data.currentUserId);
        setUsers(data.users);
        setPosts(data.posts);
        setComments(data.comments);
        setNotifications(data.notifications);
        setConversations(data.conversations);
        setMessages(data.messages);
      })
      .catch((err) => console.error("[initialBootstrap]", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load active sessions from Neon Auth when signed in
  useEffect(() => {
    if (!currentUserId) return;
    let cancelled = false;
    const listSessions = (
      authClient as unknown as {
        listSessions?: () => Promise<{
          data?: Array<{
            id: string;
            token?: string;
            userAgent?: string | null;
            ipAddress?: string | null;
            updatedAt?: string | Date;
          }>;
        }>;
      }
    ).listSessions;

    if (typeof listSessions === "function") {
      listSessions()
        .then((res) => {
          if (cancelled || !res?.data) return;
          setDevices(
            res.data.map((s, idx) => ({
              id: s.token || s.id,
              device: s.userAgent?.includes("Mobile")
                ? "Mobile Browser"
                : "Desktop Browser",
              browser: s.userAgent?.slice(0, 48) || "Web Session",
              location: s.ipAddress || "Active Session",
              lastActive: idx === 0 ? "Active now" : "Recent",
              isCurrent: idx === 0,
            }))
          );
        })
        .catch(() => {
          // ignore if unavailable
        });
    }
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // Sync live wall-clock time on client for 1-hour edit countdowns
  useEffect(() => {
    const syncTimer = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearTimeout(syncTimer);
      clearInterval(interval);
    };
  }, []);

  const currentUser = useMemo(
    () =>
      currentUserId
        ? users.find((u) => u.id === currentUserId) ?? null
        : null,
    [users, currentUserId]
  );

  const isAuthenticated = Boolean(currentUser);

  const requireAuth = useCallback(
    (actionLabel = "continue") => {
      if (currentUser) return true;
      setAuthPromptReason(actionLabel);
      setAuthPromptOpen(true);
      return false;
    },
    [currentUser]
  );

  const unreadNotificationsCount = useMemo(
    () => (currentUser ? notifications.filter((n) => !n.read).length : 0),
    [currentUser, notifications]
  );

  const suggestedUsers = useMemo(() => {
    const candidates = users.filter(
      (u) => u.id !== currentUserId && !u.isFollowing
    );
    if (candidates.length <= 4) return candidates;
    const rotated = [
      ...candidates.slice(suggestSeed % candidates.length),
      ...candidates.slice(0, suggestSeed % candidates.length),
    ];
    return rotated.slice(0, 4);
  }, [users, currentUserId, suggestSeed]);

  const shuffleSuggestedUsers = useCallback(() => {
    setSuggestSeed((s) => s + 1);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
      toast.info("Signed out cleanly.");
      // Full page reload resets Realtime subscriptions cleanly on session change
      window.location.href = "/";
    } catch {
      toast.error("Failed to sign out.");
    }
  }, []);

  const createPost = useCallback(
    async (input: CreatePostInput): Promise<PostDTO | null> => {
      if (!currentUser) {
        requireAuth("create a post");
        return null;
      }
      const trimmed = input.content.trim();
      if (!trimmed && input.images.length === 0) {
        toast.error("Add text or at least one image to publish.");
        return null;
      }

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: trimmed,
          images: input.images,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        post?: PostDTO;
        error?: string;
      };
      if (!res.ok || !data.post) {
        toast.error(data.error || "Failed to publish post.");
        return null;
      }

      const created = data.post;
      setPosts((prev) =>
        prev.some((p) => p.id === created.id) ? prev : [created, ...prev]
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id ? { ...u, postsCount: u.postsCount + 1 } : u
        )
      );
      toast.success("Post published! You have 1 hour to edit it.");
      return created;
    },
    [currentUser, requireAuth]
  );

  const updatePost = useCallback(
    async (
      input: UpdatePostInput
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: "Sign in required." };
      const target = posts.find((p) => p.id === input.postId);
      if (!target) return { ok: false, error: "Post not found." };
      if (!isWithinEditWindow(target.createdAt, new Date(nowMs))) {
        const error = "The 1-hour edit window has expired for this post.";
        toast.error(error);
        return { ok: false, error };
      }

      const res = await fetch(`/api/posts/${input.postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: input.content,
          images: input.images.map((i) => ({
            id: i.id,
            url: i.url,
            fileKey: i.fileKey,
            alt: i.alt,
          })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        content?: string | null;
        editedAt?: string | null;
        images?: PostImageItem[];
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to update post.");
        return { ok: false, error: data.error };
      }

      setPosts((prev) =>
        prev.map((p) =>
          p.id === input.postId
            ? {
                ...p,
                content: data.content ?? null,
                editedAt: data.editedAt ?? new Date().toISOString(),
                images: data.images ?? p.images,
              }
            : p
        )
      );
      toast.success("Post updated.");
      return { ok: true };
    },
    [currentUser, nowMs, posts]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!currentUser) return;
      const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete post.");
        return;
      }
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setComments((prev) => prev.filter((c) => c.postId !== postId));
      setNotifications((prev) => prev.filter((n) => n.post?.id !== postId));
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id
            ? { ...u, postsCount: Math.max(0, u.postsCount - 1) }
            : u
        )
      );
      toast.success("Post deleted.");
    },
    [currentUser]
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!requireAuth("like posts")) return;
      let nextLiked = false;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          nextLiked = !p.viewerHasLiked;
          return {
            ...p,
            viewerHasLiked: nextLiked,
            likesCount: Math.max(0, p.likesCount + (nextLiked ? 1 : -1)),
          };
        })
      );
      const res = await fetch(`/api/posts/${postId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "like" }),
      });
      if (!res.ok) {
        void refreshBootstrap();
        toast.error("Could not update like.");
      } else if (nextLiked) {
        toast.success("Liked post");
      }
    },
    [refreshBootstrap, requireAuth]
  );

  const toggleRepost = useCallback(
    async (postId: string) => {
      if (!requireAuth("repost")) return;
      let nextReposted = false;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          nextReposted = !p.viewerHasReposted;
          return {
            ...p,
            viewerHasReposted: nextReposted,
            repostsCount: Math.max(0, p.repostsCount + (nextReposted ? 1 : -1)),
          };
        })
      );
      const res = await fetch(`/api/posts/${postId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "repost" }),
      });
      if (!res.ok) {
        void refreshBootstrap();
        toast.error("Could not update repost.");
      } else {
        toast.success(
          nextReposted ? "Reposted to your followers" : "Removed repost"
        );
      }
    },
    [refreshBootstrap, requireAuth]
  );

  const toggleBookmark = useCallback(
    async (postId: string) => {
      if (!requireAuth("bookmark posts")) return;
      let nextBookmarked = false;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          nextBookmarked = !p.viewerHasBookmarked;
          return { ...p, viewerHasBookmarked: nextBookmarked };
        })
      );
      const res = await fetch(`/api/posts/${postId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bookmark" }),
      });
      if (!res.ok) {
        void refreshBootstrap();
        toast.error("Could not update bookmark.");
      } else {
        toast.success(
          nextBookmarked
            ? "Saved to your private Bookmarks"
            : "Removed from Bookmarks"
        );
      }
    },
    [refreshBootstrap, requireAuth]
  );

  const toggleFollow = useCallback(
    async (targetUserId: string) => {
      if (!currentUser) {
        requireAuth("follow people");
        return;
      }
      if (targetUserId === currentUser.id) return;

      const target = users.find((u) => u.id === targetUserId);
      if (!target) return;
      const nextFollowing = !target.isFollowing;

      setUsers((prev) =>
        prev.map((u) => {
          if (u.id === targetUserId) {
            return {
              ...u,
              isFollowing: nextFollowing,
              followersCount: Math.max(
                0,
                u.followersCount + (nextFollowing ? 1 : -1)
              ),
            };
          }
          if (u.id === currentUser.id) {
            return {
              ...u,
              followingCount: Math.max(
                0,
                u.followingCount + (nextFollowing ? 1 : -1)
              ),
            };
          }
          return u;
        })
      );

      const res = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId }),
      });
      if (!res.ok) {
        void refreshBootstrap();
        toast.error("Could not update follow status.");
      } else {
        toast.success(
          nextFollowing
            ? target.followsYou
              ? `Followed @${target.username} back`
              : `Following @${target.username}`
            : `Unfollowed @${target.username}`
        );
      }
    },
    [currentUser, refreshBootstrap, requireAuth, users]
  );

  const addComment = useCallback(
    async (postId: string, content: string): Promise<CommentDTO | null> => {
      if (!currentUser) {
        requireAuth("comment on posts");
        return null;
      }
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        comment?: CommentDTO;
        error?: string;
      };
      if (!res.ok || !data.comment) {
        toast.error(data.error || "Could not post comment.");
        return null;
      }
      const created = data.comment;
      setComments((prev) => [...prev, created]);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p
        )
      );
      toast.success("Comment posted!");
      return created;
    },
    [currentUser, requireAuth]
  );

  const updateComment = useCallback(
    async (
      commentId: string,
      content: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: "Sign in required." };
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        content?: string;
        editedAt?: string | null;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Could not update comment.");
        return { ok: false, error: data.error };
      }
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {
                ...c,
                content: data.content ?? content,
                editedAt: data.editedAt ?? new Date().toISOString(),
              }
            : c
        )
      );
      toast.success("Comment updated.");
      return { ok: true };
    },
    [currentUser]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!currentUser) return;
      const target = comments.find((c) => c.id === commentId);
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Failed to delete comment.");
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      if (target) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === target.postId
              ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) }
              : p
          )
        );
      }
      toast.success("Comment deleted.");
    },
    [comments, currentUser]
  );

  const updateProfile = useCallback(
    async (
      input: UpdateProfileInput
    ): Promise<{ ok: boolean; error?: string; username?: string }> => {
      if (!currentUser) return { ok: false, error: "Sign in required." };
      const cleanedUsername = normalizeUsername(input.username);
      const validation = validateUsername(cleanedUsername);
      if (!validation.valid) {
        toast.error(validation.error);
        return { ok: false, error: validation.error };
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          username: cleanedUsername,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: {
          username: string;
          name: string;
          bio: string | null;
          location: string | null;
          website: string | null;
          avatarUrl: string | null;
          bannerUrl: string | null;
        };
        error?: string;
      };
      if (!res.ok || !data.user) {
        toast.error(data.error || "Could not update profile.");
        return { ok: false, error: data.error };
      }

      await refreshBootstrap();
      toast.success("Profile updated!");
      return { ok: true, username: data.user.username };
    },
    [currentUser, refreshBootstrap]
  );

  const updateAccountEmail = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: "Sign in required." };
      const trimmed = email.trim().toLowerCase();
      const changeEmailFn = (
        authClient as unknown as {
          changeEmail?: (args: {
            newEmail: string;
            callbackURL?: string;
          }) => Promise<{ error?: { message?: string } }>;
        }
      ).changeEmail;

      if (typeof changeEmailFn === "function") {
        const res = await changeEmailFn({
          newEmail: trimmed,
          callbackURL: "/settings",
        });
        if (res?.error) {
          return {
            ok: false,
            error: res.error.message || "Could not update email.",
          };
        }
        toast.success("Verification email sent to update your primary address.");
        return { ok: true };
      }
      return { ok: false, error: "Email updates are not enabled on this branch." };
    },
    [currentUser]
  );

  const markNotificationRead = useCallback(async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: notificationId }),
    }).catch(() => undefined);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => undefined);
    toast.success("All notifications marked as read.");
  }, []);

  const revokeDevice = useCallback(async (deviceToken: string) => {
    const revokeFn = (
      authClient as unknown as {
        revokeSession?: (args: { token: string }) => Promise<unknown>;
      }
    ).revokeSession;
    if (typeof revokeFn === "function") {
      await revokeFn({ token: deviceToken }).catch(() => undefined);
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceToken));
    toast.success("Session revoked.");
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!currentUser) return;
    const res = await fetch("/api/account/delete", { method: "POST" });
    if (!res.ok) {
      toast.error("Failed to delete account data.");
      return;
    }
    const deleteUserFn = (
      authClient as unknown as { deleteUser?: () => Promise<unknown> }
    ).deleteUser;
    if (typeof deleteUserFn === "function") {
      await deleteUserFn().catch(() => undefined);
    }
    await authClient.signOut().catch(() => undefined);
    toast.success("Account deleted.");
    window.location.href = "/";
  }, [currentUser]);

  const getUserByUsername = useCallback(
    (username: string) =>
      users.find((u) => u.username.toLowerCase() === username.toLowerCase()),
    [users]
  );

  const getCommentsForPost = useCallback(
    (postId: string) =>
      comments
        .filter((c) => c.postId === postId)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [comments]
  );

  const value: SocialStoreValue = {
    nowMs,
    loading,
    users,
    currentUser,
    isAuthenticated,
    posts,
    comments,
    notifications,
    conversations,
    setConversations,
    messages,
    setMessages,
    unreadNotificationsCount,
    devices: currentUserId ? devices : [],
    suggestedUsers,
    realtimeStatus,
    setRealtimeStatus,
    refreshBootstrap,
    shuffleSuggestedUsers,
    composerOpen,
    setComposerOpen,
    authPromptOpen,
    setAuthPromptOpen,
    authPromptReason,
    requireAuth,
    signOut,
    createPost,
    updatePost,
    deletePost,
    toggleLike,
    toggleRepost,
    toggleBookmark,
    toggleFollow,
    addComment,
    updateComment,
    deleteComment,
    updateProfile,
    updateAccountEmail,
    markNotificationRead,
    markAllNotificationsRead,
    revokeDevice,
    deleteAccount,
    getUserByUsername,
    getCommentsForPost,
  };

  return (
    <SocialStoreContext.Provider value={value}>
      {children}
    </SocialStoreContext.Provider>
  );
}

export function useSocialStore(): SocialStoreValue {
  const ctx = useContext(SocialStoreContext);
  if (!ctx) {
    throw new Error("useSocialStore must be used inside SocialStoreProvider");
  }
  return ctx;
}
