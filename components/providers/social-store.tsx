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
import {
  clearBootstrapCache,
  readBootstrapCache,
  writeBootstrapCache,
} from "@/lib/client-cache";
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
  StoryDTO,
  UserProfile,
} from "@/lib/types";

interface CreateStoryInput {
  mediaUrl?: string | null;
  mediaKey?: string | null;
  caption?: string | null;
  bgGradient?: string | null;
}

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

function parseValidRealtimeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("$")) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "wss:" ||
      parsed.protocol === "ws:"
    ) {
      return trimmed;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

export interface InitialBootstrapData {
  currentUserId: string | null;
  realtimeUrl?: string | null;
  users: UserProfile[];
  posts: PostDTO[];
  stories?: StoryDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  messages: MessageDTO[];
}

type BootstrapResponse = InitialBootstrapData;

interface SocialStoreValue {
  nowMs: number;
  loading: boolean;
  bootstrapError: boolean;
  users: UserProfile[];
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  posts: PostDTO[];
  stories: StoryDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  setConversations: React.Dispatch<React.SetStateAction<ConversationDTO[]>>;
  messages: MessageDTO[];
  setMessages: React.Dispatch<React.SetStateAction<MessageDTO[]>>;
  unreadNotificationsCount: number;
  devices: ActiveSessionDevice[];
  suggestedUsers: UserProfile[];
  suggestedPool: UserProfile[];
  realtimeUrl: string | null;
  realtimeStatus: string;
  setRealtimeStatus: (status: string) => void;
  refreshBootstrap: () => Promise<void>;
  shuffleSuggestedUsers: () => void;
  composerOpen: boolean;
  setComposerOpen: (open: boolean) => void;
  authPromptOpen: boolean;
  setAuthPromptOpen: (open: boolean) => void;
  authPromptMode: "sign-in" | "sign-up";
  authPromptReason: string;
  openAuthModal: (mode?: "sign-in" | "sign-up", reason?: string) => void;
  requireAuth: (actionLabel?: string) => boolean;
  signOut: () => Promise<void>;
  createPost: (input: CreatePostInput) => Promise<PostDTO | null>;
  updatePost: (
    input: UpdatePostInput
  ) => Promise<{ ok: boolean; error?: string }>;
  deletePost: (postId: string) => Promise<void>;
  createStory: (input: CreateStoryInput) => Promise<StoryDTO | null>;
  deleteStory: (storyId: string) => Promise<void>;
  markStoryViewed: (storyId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  toggleRepost: (postId: string) => Promise<void>;
  toggleBookmark: (postId: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<boolean>;
  addComment: (
    postId: string,
    content: string,
    parentId?: string | null
  ) => Promise<CommentDTO | null>;
  updateComment: (
    commentId: string,
    content: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteComment: (commentId: string) => Promise<void>;
  toggleCommentReaction: (commentId: string, emoji: string) => Promise<void>;
  updateProfile: (
    input: UpdateProfileInput
  ) => Promise<{ ok: boolean; error?: string; username?: string }>;
  updatePrivacySettings: (input: {
    hideFollowers?: boolean;
    hideFollowing?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateAccountEmail: (
    email: string
  ) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (options?: { silent?: boolean }) => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  upsertUser: (user: UserProfile) => void;
  getUserByUsername: (username: string) => UserProfile | undefined;
  getCommentsForPost: (postId: string) => CommentDTO[];
}

const SocialStoreContext = createContext<SocialStoreValue | null>(null);

export function SocialStoreProvider({
  children,
  initialData,
}: {
  children: React.ReactNode;
  initialData?: InitialBootstrapData | null;
}) {
  const [nowMs, setNowMs] = useState<number>(SSR_BASELINE_MS);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [bootstrapError, setBootstrapError] = useState<boolean>(false);
  const [users, setUsers] = useState<UserProfile[]>(
    () => initialData?.users ?? []
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    () => initialData?.currentUserId ?? null
  );
  const [posts, setPosts] = useState<PostDTO[]>(() => initialData?.posts ?? []);
  const [stories, setStories] = useState<StoryDTO[]>(
    () => initialData?.stories ?? []
  );
  const [comments, setComments] = useState<CommentDTO[]>(
    () => initialData?.comments ?? []
  );
  const [notifications, setNotifications] = useState<NotificationDTO[]>(
    () => initialData?.notifications ?? []
  );
  const [conversations, setConversations] = useState<ConversationDTO[]>(
    () => initialData?.conversations ?? []
  );
  const [messages, setMessages] = useState<MessageDTO[]>(
    () => initialData?.messages ?? []
  );
  const [devices, setDevices] = useState<ActiveSessionDevice[]>([]);
  const [randomSuggested, setRandomSuggested] = useState<UserProfile[]>([]);
  const [realtimeUrl, setRealtimeUrl] = useState<string | null>(
    () =>
      parseValidRealtimeUrl(initialData?.realtimeUrl) ??
      parseValidRealtimeUrl(process.env.NEXT_PUBLIC_NEON_REALTIME_URL)
  );
  const [realtimeStatus, setRealtimeStatus] = useState("connecting");
  const [composerOpen, setComposerOpen] = useState(false);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [authPromptMode, setAuthPromptMode] = useState<"sign-in" | "sign-up">(
    "sign-in"
  );
  const [authPromptReason, setAuthPromptReason] = useState("");

  const hasInitialDataRef = useRef(Boolean(initialData));
  const fetchingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const commentReactionSeqRef = useRef(new Map<string, number>());

  const applyBootstrap = useCallback(
    (data: BootstrapResponse, options?: { persist?: boolean }) => {
      setCurrentUserId(data.currentUserId);
      const serverRealtimeUrl = parseValidRealtimeUrl(data.realtimeUrl);
      if (serverRealtimeUrl) {
        setRealtimeUrl(serverRealtimeUrl);
      }
      setUsers(data.users);
      setPosts(data.posts);
      setStories(data.stories ?? []);
      setComments(data.comments);
      setNotifications(data.notifications);
      setConversations((prev) => {
        const prevTyping = new Map(prev.map((c) => [c.id, c.isTyping]));
        return data.conversations.map((c) => ({
          ...c,
          isTyping: c.isTyping || Boolean(prevTyping.get(c.id)),
        }));
      });
      setMessages(data.messages);
      setBootstrapError(false);

      if (options?.persist !== false) {
        writeBootstrapCache({
          currentUserId: data.currentUserId,
          realtimeUrl: serverRealtimeUrl ?? data.realtimeUrl ?? null,
          users: data.users,
          posts: data.posts,
          stories: data.stories ?? [],
          comments: data.comments,
          notifications: data.notifications,
          conversations: data.conversations,
          messages: data.messages,
        });
      }
    },
    []
  );

  const refreshBootstrap = useCallback(async () => {
    if (fetchingRef.current) {
      pendingRefreshRef.current = true;
      return;
    }
    fetchingRef.current = true;
    try {
      do {
        pendingRefreshRef.current = false;
        const res = await fetch("/api/bootstrap", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) {
          setBootstrapError(true);
          break;
        }
        const data = (await res.json()) as BootstrapResponse;
        lastFetchedAtRef.current = Date.now();
        applyBootstrap(data);
      } while (pendingRefreshRef.current);
    } catch (err) {
      console.error("[refreshBootstrap]", err);
      setBootstrapError(true);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [applyBootstrap]);

  // Hydrate immediately from browser cache (stale-while-revalidate),
  // then load fresh data from Lakebase Postgres + Neon Auth with automatic retries.
  useEffect(() => {
    let cancelled = false;

    const cached = readBootstrapCache();
    if (cached && (!hasInitialDataRef.current || cached.currentUserId !== null)) {
      queueMicrotask(() => {
        if (cancelled) return;
        applyBootstrap(cached, { persist: false });
        setLoading(false);
      });
    }

    const retryDelays = [0, 800, 2000, 4000];

    async function loadWithRetry() {
      for (let attempt = 0; attempt < retryDelays.length; attempt++) {
        if (cancelled) return;
        const delay = retryDelays[attempt];
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          if (cancelled) return;
        }
        try {
          const res = await fetch("/api/bootstrap", {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (!res.ok) {
            throw new Error(`Bootstrap HTTP ${res.status}`);
          }
          const data = (await res.json()) as BootstrapResponse;
          if (cancelled) return;
          lastFetchedAtRef.current = Date.now();
          applyBootstrap(data);
          setLoading(false);
          return;
        } catch (err) {
          console.error(`[initialBootstrap attempt ${attempt + 1}]`, err);
        }
      }
      if (!cancelled) {
        setBootstrapError(true);
        setLoading(false);
      }
    }

    void loadWithRetry();

    const handleVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAtRef.current > 30_000
      ) {
        void refreshBootstrap();
      }
    };
    const handleOnline = () => {
      void refreshBootstrap();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
    };
  }, [applyBootstrap, refreshBootstrap]);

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

  const openAuthModal = useCallback(
    (mode: "sign-in" | "sign-up" = "sign-in", reason = "") => {
      setAuthPromptMode(mode);
      setAuthPromptReason(reason);
      setAuthPromptOpen(true);
    },
    []
  );

  const requireAuth = useCallback(
    (actionLabel = "continue") => {
      if (currentUser) return true;
      setAuthPromptMode("sign-in");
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

  const fetchSuggestedUsers = useCallback(async (limit = 6) => {
    try {
      const res = await fetch(`/api/users/suggested?limit=${limit}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { users?: UserProfile[] };
      if (Array.isArray(data.users)) {
        setRandomSuggested(data.users);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users/suggested?limit=12", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ users?: UserProfile[] }>) : null
      )
      .then((data) => {
        if (!cancelled && Array.isArray(data?.users)) {
          setRandomSuggested(data.users);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  const suggestedPool = useMemo(() => {
    const followedMap = new Map(users.map((u) => [u.id, Boolean(u.isFollowing)]));
    if (randomSuggested.length > 0) {
      return randomSuggested
        .filter((u) => u.id !== currentUserId && !followedMap.get(u.id))
        .map((u) => ({
          ...u,
          isFollowing: followedMap.get(u.id) ?? Boolean(u.isFollowing),
        }));
    }
    return users.filter((u) => u.id !== currentUserId && !u.isFollowing);
  }, [currentUserId, randomSuggested, users]);

  const suggestedUsers = useMemo(
    () => suggestedPool.slice(0, 4),
    [suggestedPool]
  );

  const shuffleSuggestedUsers = useCallback(() => {
    void fetchSuggestedUsers(12);
  }, [fetchSuggestedUsers]);

  const signOut = useCallback(async () => {
    try {
      clearBootstrapCache();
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

  const createStory = useCallback(
    async (input: CreateStoryInput): Promise<StoryDTO | null> => {
      if (!currentUser) {
        requireAuth("share a story");
        return null;
      }
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as {
        story?: StoryDTO;
        error?: string;
      };
      if (!res.ok || !data.story) {
        toast.error(data.error || "Could not share story.");
        return null;
      }
      const created = data.story;
      setStories((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created]
      );
      toast.success("Story shared! Visible for 24 hours.");
      return created;
    },
    [currentUser, requireAuth]
  );

  const deleteStory = useCallback(
    async (storyId: string) => {
      if (!currentUser) return;
      const res = await fetch(`/api/stories/${storyId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete story.");
        return;
      }
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      toast.success("Story deleted.");
    },
    [currentUser]
  );

  const markStoryViewed = useCallback(
    async (storyId: string) => {
      if (!currentUser) return;
      setStories((prev) =>
        prev.map((s) =>
          s.id === storyId ? { ...s, viewerHasViewed: true } : s
        )
      );
      await fetch(`/api/stories/${storyId}/view`, { method: "POST" }).catch(
        () => undefined
      );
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
    async (targetUserId: string): Promise<boolean> => {
      if (!currentUser) {
        requireAuth("follow people");
        return false;
      }
      if (targetUserId === currentUser.id) return false;

      const target = users.find((u) => u.id === targetUserId);
      const nextFollowing = target ? !target.isFollowing : true;

      if (target) {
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
      }

      try {
        const res = await fetch("/api/follows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId }),
        });
        if (!res.ok) {
          void refreshBootstrap();
          toast.error("Could not update follow status.");
          return false;
        }
        if (!target) {
          void refreshBootstrap();
        } else {
          toast.success(
            nextFollowing
              ? target.followsYou
                ? `Followed @${target.username} back`
                : `Following @${target.username}`
              : `Unfollowed @${target.username}`
          );
        }
        return true;
      } catch {
        void refreshBootstrap();
        toast.error("Could not update follow status.");
        return false;
      }
    },
    [currentUser, refreshBootstrap, requireAuth, users]
  );

  const addComment = useCallback(
    async (
      postId: string,
      content: string,
      parentId?: string | null
    ): Promise<CommentDTO | null> => {
      if (!currentUser) {
        requireAuth("comment on posts");
        return null;
      }
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, parentId: parentId ?? null }),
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
      setComments((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p
        )
      );
      toast.success(parentId ? "Reply posted!" : "Comment posted!");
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
      const data = (await res.json().catch(() => ({}))) as {
        postId?: string;
        deletedCount?: number;
        commentsCount?: number;
      };
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parentId !== commentId)
      );
      const targetPostId = data.postId ?? target?.postId;
      if (targetPostId && typeof data.commentsCount === "number") {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === targetPostId
              ? { ...p, commentsCount: Math.max(0, data.commentsCount!) }
              : p
          )
        );
      } else if (targetPostId && typeof data.deletedCount === "number") {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === targetPostId
              ? {
                  ...p,
                  commentsCount: Math.max(
                    0,
                    p.commentsCount - data.deletedCount!
                  ),
                }
              : p
          )
        );
      } else {
        void refreshBootstrap();
      }
      toast.success("Comment deleted.");
    },
    [comments, currentUser, refreshBootstrap]
  );

  const toggleCommentReaction = useCallback(
    async (commentId: string, emoji: string) => {
      if (!requireAuth("react to comments") || !currentUser) return;

      const userId = currentUser.id;
      const opKey = `${commentId}:${emoji}`;
      const seq = (commentReactionSeqRef.current.get(opKey) ?? 0) + 1;
      commentReactionSeqRef.current.set(opKey, seq);

      const applyReactionMembership = (active: boolean) => {
        setComments((prev) =>
          prev.map((c) => {
            if (c.id !== commentId) return c;
            const currentReactions = c.reactions ?? [];
            const existing = currentReactions.find((r) => r.emoji === emoji);
            if (!existing) {
              if (!active) return c;
              return {
                ...c,
                reactions: [...currentReactions, { emoji, userIds: [userId] }],
              };
            }
            const hasReacted = existing.userIds.includes(userId);
            if (hasReacted === active) return c;
            const nextUserIds = active
              ? [...existing.userIds, userId]
              : existing.userIds.filter((id) => id !== userId);
            return {
              ...c,
              reactions: nextUserIds.length
                ? currentReactions.map((r) =>
                    r.emoji === emoji ? { ...r, userIds: nextUserIds } : r
                  )
                : currentReactions.filter((r) => r.emoji !== emoji),
            };
          })
        );
      };

      setComments((prev) =>
        prev.map((c) => {
          if (c.id !== commentId) return c;
          const currentReactions = c.reactions ?? [];
          const existing = currentReactions.find((r) => r.emoji === emoji);
          if (!existing) {
            return {
              ...c,
              reactions: [...currentReactions, { emoji, userIds: [userId] }],
            };
          }
          const hasReacted = existing.userIds.includes(userId);
          const nextUserIds = hasReacted
            ? existing.userIds.filter((id) => id !== userId)
            : [...existing.userIds, userId];
          return {
            ...c,
            reactions: nextUserIds.length
              ? currentReactions.map((r) =>
                  r.emoji === emoji ? { ...r, userIds: nextUserIds } : r
                )
              : currentReactions.filter((r) => r.emoji !== emoji),
          };
        })
      );

      try {
        const res = await fetch(`/api/comments/${commentId}/react`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emoji }),
        });
        if (!res.ok) {
          if (commentReactionSeqRef.current.get(opKey) === seq) {
            void refreshBootstrap();
            toast.error("Could not update reaction.");
          }
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          active?: boolean;
        };
        if (commentReactionSeqRef.current.get(opKey) !== seq) {
          return;
        }
        if (typeof data.active === "boolean") {
          applyReactionMembership(data.active);
        }
      } catch {
        if (commentReactionSeqRef.current.get(opKey) === seq) {
          void refreshBootstrap();
          toast.error("Could not update reaction.");
        }
      }
    },
    [currentUser, refreshBootstrap, requireAuth]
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

  const updatePrivacySettings = useCallback(
    async (input: {
      hideFollowers?: boolean;
      hideFollowing?: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: "Sign in required." };

      const prevHideFollowers = Boolean(currentUser.hideFollowers);
      const prevHideFollowing = Boolean(currentUser.hideFollowing);
      const nextHideFollowers = input.hideFollowers ?? prevHideFollowers;
      const nextHideFollowing = input.hideFollowing ?? prevHideFollowing;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                hideFollowers: nextHideFollowers,
                hideFollowing: nextHideFollowing,
              }
            : u
        )
      );

      const res = await fetch("/api/profile/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as {
        hideFollowers?: boolean;
        hideFollowing?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === currentUser.id
              ? {
                  ...u,
                  hideFollowers: prevHideFollowers,
                  hideFollowing: prevHideFollowing,
                }
              : u
          )
        );
        const msg = data.error || "Could not update privacy settings.";
        toast.error(msg);
        return { ok: false, error: msg };
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                hideFollowers: data.hideFollowers ?? nextHideFollowers,
                hideFollowing: data.hideFollowing ?? nextHideFollowing,
              }
            : u
        )
      );
      toast.success("Privacy settings updated.");
      return { ok: true };
    },
    [currentUser]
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

  const markAllNotificationsRead = useCallback(
    async (options?: { silent?: boolean }) => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      }).catch(() => undefined);
      if (!options?.silent) {
        toast.success("All notifications marked as read.");
      }
    },
    []
  );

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
    clearBootstrapCache();
    await authClient.signOut().catch(() => undefined);
    toast.success("Account deleted.");
    window.location.href = "/";
  }, [currentUser]);

  const upsertUser = useCallback((user: UserProfile) => {
    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === user.id);
      if (idx === -1) return [...prev, user];
      const next = [...prev];
      next[idx] = { ...next[idx], ...user };
      return next;
    });
  }, []);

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
    bootstrapError,
    users,
    currentUser,
    isAuthenticated,
    posts,
    stories,
    comments,
    notifications,
    conversations,
    setConversations,
    messages,
    setMessages,
    unreadNotificationsCount,
    devices: currentUserId ? devices : [],
    suggestedUsers,
    suggestedPool,
    realtimeUrl,
    realtimeStatus,
    setRealtimeStatus,
    refreshBootstrap,
    shuffleSuggestedUsers,
    composerOpen,
    setComposerOpen,
    authPromptOpen,
    setAuthPromptOpen,
    authPromptMode,
    authPromptReason,
    openAuthModal,
    requireAuth,
    signOut,
    createPost,
    updatePost,
    deletePost,
    createStory,
    deleteStory,
    markStoryViewed,
    toggleLike,
    toggleRepost,
    toggleBookmark,
    toggleFollow,
    addComment,
    updateComment,
    deleteComment,
    toggleCommentReaction,
    updateProfile,
    updatePrivacySettings,
    updateAccountEmail,
    markNotificationRead,
    markAllNotificationsRead,
    revokeDevice,
    deleteAccount,
    upsertUser,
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
