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
import {
  clearBootstrapCache,
  readBootstrapCache,
  writeBootstrapCache,
} from "@/lib/client-cache";
import { isWithinEditWindow } from "@/lib/domain/edit-window";
import { normalizeUsername, validateUsername } from "@/lib/domain/username";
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

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export interface InitialBootstrapData {
  currentUserId: string | null;
  realtimeUrl?: string | null;
  users: UserProfile[];
  posts: PostDTO[];
  nextPostsCursor?: string | null;
  stories?: StoryDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  messages: MessageDTO[];
}

type BootstrapResponse = InitialBootstrapData;

interface SocialStoreValue {
  loading: boolean;
  bootstrapError: boolean;
  users: UserProfile[];
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  posts: PostDTO[];
  nextPostsCursor: string | null;
  loadingMorePosts: boolean;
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
  hydrateBootstrap: (data: InitialBootstrapData | null) => void;
  refreshBootstrap: () => Promise<void>;
  loadMorePosts: () => Promise<void>;
  loadDevices: () => Promise<void>;
  upsertPost: (post: PostDTO, options?: { prepend?: boolean }) => void;
  patchPost: (postId: string, patch: Partial<PostDTO>) => void;
  removePost: (postId: string) => void;
  mergePosts: (incoming: PostDTO[]) => void;
  replaceStories: (nextStories: StoryDTO[]) => void;
  removeStory: (storyId: string) => void;
  replaceNotifications: (nextNotifications: NotificationDTO[]) => void;
  replacePostComments: (postId: string, nextComments: CommentDTO[]) => void;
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
  getUserById: (userId: string) => UserProfile | undefined;
  getUserByUsername: (username: string) => UserProfile | undefined;
  getCommentsForPost: (postId: string) => CommentDTO[];
}

const SocialStoreContext = createContext<SocialStoreValue | null>(null);

export function SocialStoreProvider({
  children,
  initialData,
  expectServerStream = false,
}: {
  children: React.ReactNode;
  initialData?: InitialBootstrapData | null;
  expectServerStream?: boolean;
}) {
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [bootstrapError, setBootstrapError] = useState<boolean>(false);
  const [users, setUsers] = useState<UserProfile[]>(
    () => initialData?.users ?? []
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    () => initialData?.currentUserId ?? null
  );
  const [posts, setPosts] = useState<PostDTO[]>(() => initialData?.posts ?? []);
  const [nextPostsCursor, setNextPostsCursor] = useState<string | null>(
    () => initialData?.nextPostsCursor ?? null
  );
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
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

  const hydratedRef = useRef(Boolean(initialData));
  const fetchingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const commentReactionSeqRef = useRef(new Map<string, number>());

  // Refs for stable action callbacks (avoids churning callbacks on every state change)
  const postsRef = useRef(posts);
  const usersRef = useRef(users);
  const commentsRef = useRef(comments);
  const nextPostsCursorRef = useRef(nextPostsCursor);
  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);
  useEffect(() => {
    commentsRef.current = comments;
  }, [comments]);
  useEffect(() => {
    nextPostsCursorRef.current = nextPostsCursor;
  }, [nextPostsCursor]);

  const userByIdMap = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );

  const userByUsernameMap = useMemo(
    () => new Map(users.map((u) => [u.username.toLowerCase(), u])),
    [users]
  );

  const commentsByPostMap = useMemo(() => {
    const map = new Map<string, CommentDTO[]>();
    for (const c of comments) {
      const list = map.get(c.postId);
      if (list) list.push(c);
      else map.set(c.postId, [c]);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
      );
    }
    return map;
  }, [comments]);

  const currentUser = useMemo(
    () => (currentUserId ? userByIdMap.get(currentUserId) ?? null : null),
    [userByIdMap, currentUserId]
  );

  const currentUserRef = useRef(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const isAuthenticated = Boolean(currentUser);

  const applyBootstrap = useCallback(
    (data: BootstrapResponse, options?: { persist?: boolean }) => {
      hydratedRef.current = true;
      setCurrentUserId(data.currentUserId);
      const serverRealtimeUrl = parseValidRealtimeUrl(data.realtimeUrl);
      if (serverRealtimeUrl) {
        setRealtimeUrl(serverRealtimeUrl);
      }
      setUsers((prev) => {
        if (prev.length === 0) return data.users;
        const incomingMap = new Map(data.users.map((u) => [u.id, u]));
        // Preserve any extra profiles already fetched via /profile/[username]
        const preserved = prev.filter((u) => !incomingMap.has(u.id));
        return [...data.users, ...preserved];
      });
      setPosts((prev) => {
        if (prev.length === 0) return data.posts;
        const incomingIds = new Set(data.posts.map((p) => p.id));
        // Keep older paginated posts already loaded below the first page
        const olderLoaded = prev.filter((p) => !incomingIds.has(p.id));
        return [...data.posts, ...olderLoaded];
      });
      setNextPostsCursor((prev) => prev ?? data.nextPostsCursor ?? null);
      setStories(data.stories ?? []);
      if (data.comments.length > 0) {
        setComments(data.comments);
      }
      setNotifications(data.notifications);
      setConversations((prev) => {
        const prevTyping = new Map(prev.map((c) => [c.id, c.isTyping]));
        return data.conversations.map((c) => ({
          ...c,
          isTyping: c.isTyping || Boolean(prevTyping.get(c.id)),
        }));
      });
      setMessages((prev) => {
        if (prev.length === 0) return data.messages;
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const m of data.messages) {
          byId.set(m.id, m);
        }
        return Array.from(byId.values());
      });
      setBootstrapError(false);
      setLoading(false);

      if (options?.persist !== false) {
        writeBootstrapCache({
          currentUserId: data.currentUserId,
          realtimeUrl: serverRealtimeUrl ?? data.realtimeUrl ?? null,
          users: data.users,
          posts: data.posts,
          nextPostsCursor: data.nextPostsCursor ?? null,
          stories: data.stories ?? [],
          comments: [],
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
      // Offline fallback: hydrate from localStorage cache only when network fails
      if (hydratedRef.current && lastFetchedAtRef.current === 0) {
      lastFetchedAtRef.current = Date.now();
    }

    if (!hydratedRef.current) {
        const cached = readBootstrapCache();
        if (cached) {
          applyBootstrap(cached, { persist: false });
          return;
        }
      }
      setBootstrapError(true);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [applyBootstrap]);

  const hydrateBootstrap = useCallback(
    (data: InitialBootstrapData | null) => {
      if (data) {
        lastFetchedAtRef.current = Date.now();
        applyBootstrap(data);
      } else if (!hydratedRef.current) {
        void refreshBootstrap();
      }
    },
    [applyBootstrap, refreshBootstrap]
  );

  // Single hydration path:
  // - If SSR streamed or passed fresh initialData, skip immediate client refetch.
  // - Only fetch /api/bootstrap on mount if no SSR data is expected (or if stream timed out).
  // - localStorage cache is used strictly as an offline fallback.
  useEffect(() => {
    let cancelled = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const loadWithRetry = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = readBootstrapCache();
        if (cached && !cancelled) {
          applyBootstrap(cached, { persist: false });
          return;
        }
      }

      const retryDelays = [0, 800, 2000];
      for (let attempt = 0; attempt < retryDelays.length; attempt++) {
        if (cancelled || hydratedRef.current) return;
        const delay = retryDelays[attempt];
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          if (cancelled || hydratedRef.current) return;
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
          return;
        } catch (err) {
          console.error(`[initialBootstrap attempt ${attempt + 1}]`, err);
        }
      }
      if (!cancelled && !hydratedRef.current) {
        const cached = readBootstrapCache();
        if (cached) {
          applyBootstrap(cached, { persist: false });
        } else {
          setBootstrapError(true);
          setLoading(false);
        }
      }
    };

    if (hydratedRef.current && lastFetchedAtRef.current === 0) {
      lastFetchedAtRef.current = Date.now();
    }

    if (!hydratedRef.current) {
      if (expectServerStream) {
        // Safety fallback if the streamed server payload hasn't arrived within 4s
        fallbackTimer = setTimeout(() => {
          if (!cancelled && !hydratedRef.current) {
            void loadWithRetry();
          }
        }, 4000);
      } else {
        void loadWithRetry();
      }
    }

    const handleVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAtRef.current > 60_000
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
      if (fallbackTimer) clearTimeout(fallbackTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
    };
  }, [applyBootstrap, expectServerStream, refreshBootstrap]);

  // Cursor-based pagination for older feed posts
  const loadMorePosts = useCallback(async () => {
    const cursor = nextPostsCursorRef.current;
    if (!cursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMorePosts(true);
    try {
      const res = await fetch(
        `/api/posts?cursor=${encodeURIComponent(cursor)}&limit=20`,
        {
          cache: "no-store",
          credentials: "same-origin",
        }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        posts?: PostDTO[];
        nextCursor?: string | null;
      };
      const incoming = Array.isArray(data.posts) ? data.posts : [];
      if (incoming.length > 0) {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const unique = incoming.filter((p) => !seen.has(p.id));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }
      setNextPostsCursor(data.nextCursor ?? null);
    } catch {
      // ignore transient network errors
    } finally {
      loadingMoreRef.current = false;
      setLoadingMorePosts(false);
    }
  }, []);

  // Lazy-load active sessions ONLY when settings page requests them
  const loadDevices = useCallback(async () => {
    if (!currentUserRef.current) return;
    try {
      const { authClient } = await import("@/lib/auth/client");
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

      if (typeof listSessions !== "function") return;
      const res = await listSessions();
      if (!res?.data) return;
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
    } catch {
      // ignore if unavailable
    }
  }, []);

  // Targeted entity patchers for Realtime & per-route loaders
  const upsertPost = useCallback(
    (post: PostDTO, options?: { prepend?: boolean }) => {
      setPosts((prev) => {
        const idx = prev.findIndex((p) => p.id === post.id);
        if (idx === -1) {
          return options?.prepend ? [post, ...prev] : [...prev, post];
        }
        const next = [...prev];
        next[idx] = { ...next[idx], ...post };
        return next;
      });
    },
    []
  );

  const patchPost = useCallback((postId: string, patch: Partial<PostDTO>) => {
    setPosts((prev) => {
      let changed = false;
      const next = prev.map((p) => {
        if (p.id !== postId) return p;
        changed = true;
        return { ...p, ...patch };
      });
      return changed ? next : prev;
    });
  }, []);

  const removePost = useCallback((postId: string) => {
    setPosts((prev) => {
      const next = prev.filter((p) => p.id !== postId);
      return next.length === prev.length ? prev : next;
    });
    setComments((prev) => prev.filter((c) => c.postId !== postId));
  }, []);

  const mergePosts = useCallback((incoming: PostDTO[]) => {
    if (incoming.length === 0) return;
    setPosts((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      for (const p of incoming) {
        byId.set(p.id, p);
      }
      return Array.from(byId.values()).sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      );
    });
  }, []);

  const replaceStories = useCallback((nextStories: StoryDTO[]) => {
    setStories(nextStories);
  }, []);

  const removeStory = useCallback((storyId: string) => {
    setStories((prev) => {
      const next = prev.filter((s) => s.id !== storyId);
      return next.length === prev.length ? prev : next;
    });
  }, []);

  const replaceNotifications = useCallback(
    (nextNotifications: NotificationDTO[]) => {
      setNotifications(nextNotifications);
    },
    []
  );

  const replacePostComments = useCallback(
    (postId: string, nextComments: CommentDTO[]) => {
      setComments((prev) => [
        ...prev.filter((c) => c.postId !== postId),
        ...nextComments,
      ]);
    },
    []
  );

  const openAuthModal = useCallback(
    (mode: "sign-in" | "sign-up" = "sign-in", reason = "") => {
      setAuthPromptMode(mode);
      setAuthPromptReason(reason);
      setAuthPromptOpen(true);
    },
    []
  );

  const requireAuth = useCallback((actionLabel = "continue") => {
    if (currentUserRef.current) return true;
    setAuthPromptMode("sign-in");
    setAuthPromptReason(actionLabel);
    setAuthPromptOpen(true);
    return false;
  }, []);

  const unreadNotificationsCount = useMemo(
    () => (currentUser ? notifications.filter((n) => !n.read).length : 0),
    [currentUser, notifications]
  );

  const fetchSuggestedUsers = useCallback(
    async (limit = 12, signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/users/suggested?limit=${limit}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { users?: UserProfile[] };
        if (Array.isArray(data.users)) {
          setRandomSuggested(data.users);
        }
      } catch {
        // ignore abort or transient network errors
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/users/suggested?limit=12", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ users?: UserProfile[] }>) : null
      )
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.users)) {
          setRandomSuggested(data.users);
        }
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [currentUserId]);

  const suggestedPool = useMemo(() => {
    if (randomSuggested.length > 0) {
      return randomSuggested
        .filter((u) => {
          if (u.id === currentUserId) return false;
          const live = userByIdMap.get(u.id);
          return !(live ? live.isFollowing : u.isFollowing);
        })
        .map((u) => {
          const live = userByIdMap.get(u.id);
          return live ? { ...u, isFollowing: live.isFollowing } : u;
        });
    }
    return users.filter((u) => u.id !== currentUserId && !u.isFollowing);
  }, [currentUserId, randomSuggested, userByIdMap, users]);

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
      const { authClient } = await import("@/lib/auth/client");
      await authClient.signOut();
      toast.info("Signed out cleanly.");
      window.location.href = "/";
    } catch {
      toast.error("Failed to sign out.");
    }
  }, []);

  const createPost = useCallback(
    async (input: CreatePostInput): Promise<PostDTO | null> => {
      const me = currentUserRef.current;
      if (!me) {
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

      if (!res.ok) {
        const message = await readErrorMessage(res, "Failed to publish post.");
        toast.error(message);
        return null;
      }

      const data = (await res.json().catch(() => ({}))) as { post?: PostDTO };
      if (!data.post) {
        toast.error("Failed to publish post.");
        return null;
      }

      const created = data.post;
      setPosts((prev) =>
        prev.some((p) => p.id === created.id) ? prev : [created, ...prev]
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.id === me.id ? { ...u, postsCount: u.postsCount + 1 } : u
        )
      );
      toast.success("Post published! You have 1 hour to edit it.");
      return created;
    },
    [requireAuth]
  );

  const updatePost = useCallback(
    async (
      input: UpdatePostInput
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUserRef.current) return { ok: false, error: "Sign in required." };
      const target = postsRef.current.find((p) => p.id === input.postId);
      if (!target) return { ok: false, error: "Post not found." };
      if (!isWithinEditWindow(target.createdAt, new Date())) {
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

      if (!res.ok) {
        const message = await readErrorMessage(res, "Failed to update post.");
        toast.error(message);
        return { ok: false, error: message };
      }

      const data = (await res.json().catch(() => ({}))) as {
        content?: string | null;
        editedAt?: string | null;
        images?: PostImageItem[];
      };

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
    []
  );

  const deletePost = useCallback(async (postId: string) => {
    const me = currentUserRef.current;
    if (!me) return;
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
        u.id === me.id
          ? { ...u, postsCount: Math.max(0, u.postsCount - 1) }
          : u
      )
    );
    toast.success("Post deleted.");
  }, []);

  const createStory = useCallback(
    async (input: CreateStoryInput): Promise<StoryDTO | null> => {
      if (!currentUserRef.current) {
        requireAuth("share a story");
        return null;
      }
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const message = await readErrorMessage(res, "Could not share story.");
        toast.error(message);
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as {
        story?: StoryDTO;
      };
      if (!data.story) {
        toast.error("Could not share story.");
        return null;
      }
      const created = data.story;
      setStories((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created]
      );
      toast.success("Story shared! Visible for 24 hours.");
      return created;
    },
    [requireAuth]
  );

  const deleteStory = useCallback(async (storyId: string) => {
    if (!currentUserRef.current) return;
    const res = await fetch(`/api/stories/${storyId}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to delete story.");
      return;
    }
    setStories((prev) => prev.filter((s) => s.id !== storyId));
    toast.success("Story deleted.");
  }, []);

  const markStoryViewed = useCallback(async (storyId: string) => {
    if (!currentUserRef.current) return;
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId ? { ...s, viewerHasViewed: true } : s
      )
    );
    await fetch(`/api/stories/${storyId}/view`, { method: "POST" }).catch(
      () => undefined
    );
  }, []);

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!requireAuth("like posts")) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextLiked = !p.viewerHasLiked;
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
        // Revert optimistic update on failure
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            const reverted = !p.viewerHasLiked;
            return {
              ...p,
              viewerHasLiked: reverted,
              likesCount: Math.max(0, p.likesCount + (reverted ? 1 : -1)),
            };
          })
        );
        toast.error("Could not update like.");
      }
    },
    [requireAuth]
  );

  const toggleRepost = useCallback(
    async (postId: string) => {
      if (!requireAuth("repost")) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextReposted = !p.viewerHasReposted;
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
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            const reverted = !p.viewerHasReposted;
            return {
              ...p,
              viewerHasReposted: reverted,
              repostsCount: Math.max(0, p.repostsCount + (reverted ? 1 : -1)),
            };
          })
        );
        toast.error("Could not update repost.");
      }
    },
    [requireAuth]
  );

  const toggleBookmark = useCallback(
    async (postId: string) => {
      if (!requireAuth("bookmark posts")) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          return { ...p, viewerHasBookmarked: !p.viewerHasBookmarked };
        })
      );
      const res = await fetch(`/api/posts/${postId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bookmark" }),
      });
      if (!res.ok) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            return { ...p, viewerHasBookmarked: !p.viewerHasBookmarked };
          })
        );
        toast.error("Could not update bookmark.");
      }
    },
    [requireAuth]
  );

  const toggleFollow = useCallback(
    async (targetUserId: string): Promise<boolean> => {
      const me = currentUserRef.current;
      if (!me) {
        requireAuth("follow people");
        return false;
      }
      if (targetUserId === me.id) return false;

      const target = usersRef.current.find((u) => u.id === targetUserId);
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
            if (u.id === me.id) {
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
          // Update suggested list optimistically if target wasn't in users yet
          setRandomSuggested((prev) =>
            prev.map((u) =>
              u.id === targetUserId ? { ...u, isFollowing: nextFollowing } : u
            )
          );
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
    [refreshBootstrap, requireAuth]
  );

  const addComment = useCallback(
    async (
      postId: string,
      content: string,
      parentId?: string | null
    ): Promise<CommentDTO | null> => {
      if (!currentUserRef.current) {
        requireAuth("comment on posts");
        return null;
      }
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, parentId: parentId ?? null }),
      });
      if (!res.ok) {
        const message = await readErrorMessage(res, "Could not post comment.");
        toast.error(message);
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as {
        comment?: CommentDTO;
      };
      if (!data.comment) {
        toast.error("Could not post comment.");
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
    [requireAuth]
  );

  const updateComment = useCallback(
    async (
      commentId: string,
      content: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUserRef.current)
        return { ok: false, error: "Sign in required." };
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const message = await readErrorMessage(
          res,
          "Could not update comment."
        );
        toast.error(message);
        return { ok: false, error: message };
      }
      const data = (await res.json().catch(() => ({}))) as {
        content?: string;
        editedAt?: string | null;
      };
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
    []
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!currentUserRef.current) return;
      const target = commentsRef.current.find((c) => c.id === commentId);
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
      }
      toast.success("Comment deleted.");
    },
    []
  );

  const toggleCommentReaction = useCallback(
    async (commentId: string, emoji: string) => {
      const me = currentUserRef.current;
      if (!requireAuth("react to comments") || !me) return;

      const userId = me.id;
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
          toast.error("Could not update reaction.");
        }
      }
    },
    [requireAuth]
  );

  const updateProfile = useCallback(
    async (
      input: UpdateProfileInput
    ): Promise<{ ok: boolean; error?: string; username?: string }> => {
      if (!currentUserRef.current)
        return { ok: false, error: "Sign in required." };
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
      if (!res.ok) {
        const message = await readErrorMessage(
          res,
          "Could not update profile."
        );
        toast.error(message);
        return { ok: false, error: message };
      }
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
      };
      if (!data.user) {
        toast.error("Could not update profile.");
        return { ok: false, error: "Could not update profile." };
      }

      await refreshBootstrap();
      toast.success("Profile updated!");
      return { ok: true, username: data.user.username };
    },
    [refreshBootstrap]
  );

  const updatePrivacySettings = useCallback(
    async (input: {
      hideFollowers?: boolean;
      hideFollowing?: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      const me = currentUserRef.current;
      if (!me) return { ok: false, error: "Sign in required." };

      const prevHideFollowers = Boolean(me.hideFollowers);
      const prevHideFollowing = Boolean(me.hideFollowing);
      const nextHideFollowers = input.hideFollowers ?? prevHideFollowers;
      const nextHideFollowing = input.hideFollowing ?? prevHideFollowing;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === me.id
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

      if (!res.ok) {
        const msg = await readErrorMessage(
          res,
          "Could not update privacy settings."
        );
        setUsers((prev) =>
          prev.map((u) =>
            u.id === me.id
              ? {
                  ...u,
                  hideFollowers: prevHideFollowers,
                  hideFollowing: prevHideFollowing,
                }
              : u
          )
        );
        toast.error(msg);
        return { ok: false, error: msg };
      }

      const data = (await res.json().catch(() => ({}))) as {
        hideFollowers?: boolean;
        hideFollowing?: boolean;
      };

      setUsers((prev) =>
        prev.map((u) =>
          u.id === me.id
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
    []
  );

  const updateAccountEmail = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUserRef.current)
        return { ok: false, error: "Sign in required." };
      const trimmed = email.trim().toLowerCase();
      const { authClient } = await import("@/lib/auth/client");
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
      return {
        ok: false,
        error: "Email updates are not enabled on this branch.",
      };
    },
    []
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
    const { authClient } = await import("@/lib/auth/client");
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
    if (!currentUserRef.current) return;
    const res = await fetch("/api/account/delete", { method: "POST" });
    if (!res.ok) {
      toast.error("Failed to delete account data.");
      return;
    }
    const { authClient } = await import("@/lib/auth/client");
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
  }, []);

  const upsertUser = useCallback((user: UserProfile) => {
    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === user.id);
      if (idx === -1) return [...prev, user];
      const next = [...prev];
      next[idx] = { ...next[idx], ...user };
      return next;
    });
  }, []);

  const getUserById = useCallback(
    (userId: string) => userByIdMap.get(userId),
    [userByIdMap]
  );

  const getUserByUsername = useCallback(
    (username: string) => userByUsernameMap.get(username.toLowerCase()),
    [userByUsernameMap]
  );

  const getCommentsForPost = useCallback(
    (postId: string) => commentsByPostMap.get(postId) ?? [],
    [commentsByPostMap]
  );

  const activeDevices = useMemo(
    () => (currentUserId ? devices : []),
    [currentUserId, devices]
  );

  const value = useMemo<SocialStoreValue>(
    () => ({
      loading,
      bootstrapError,
      users,
      currentUser,
      isAuthenticated,
      posts,
      nextPostsCursor,
      loadingMorePosts,
      stories,
      comments,
      notifications,
      conversations,
      setConversations,
      messages,
      setMessages,
      unreadNotificationsCount,
      devices: activeDevices,
      suggestedUsers,
      suggestedPool,
      realtimeUrl,
      realtimeStatus,
      setRealtimeStatus,
      hydrateBootstrap,
      refreshBootstrap,
      loadMorePosts,
      loadDevices,
      upsertPost,
      patchPost,
      removePost,
      mergePosts,
      replaceStories,
      removeStory,
      replaceNotifications,
      replacePostComments,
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
      getUserById,
      getUserByUsername,
      getCommentsForPost,
    }),
    [
      loading,
      bootstrapError,
      users,
      currentUser,
      isAuthenticated,
      posts,
      nextPostsCursor,
      loadingMorePosts,
      stories,
      comments,
      notifications,
      conversations,
      messages,
      unreadNotificationsCount,
      activeDevices,
      suggestedUsers,
      suggestedPool,
      realtimeUrl,
      realtimeStatus,
      hydrateBootstrap,
      refreshBootstrap,
      loadMorePosts,
      loadDevices,
      upsertPost,
      patchPost,
      removePost,
      mergePosts,
      replaceStories,
      removeStory,
      replaceNotifications,
      replacePostComments,
      shuffleSuggestedUsers,
      composerOpen,
      authPromptOpen,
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
      getUserById,
      getUserByUsername,
      getCommentsForPost,
    ]
  );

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
