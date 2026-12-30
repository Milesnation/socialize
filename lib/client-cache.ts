import type {
  CommentDTO,
  ConversationDTO,
  MessageDTO,
  NotificationDTO,
  PostDTO,
  StoryDTO,
  UserProfile,
} from "@/lib/types";

const CACHE_KEY = "socialize:bootstrap:v1";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface CachedBootstrapSnapshot {
  savedAt: number;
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

export function readBootstrapCache(): CachedBootstrapSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedBootstrapSnapshot>;
    if (
      !parsed ||
      typeof parsed.savedAt !== "number" ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.posts)
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) {
      window.localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return {
      savedAt: parsed.savedAt,
      currentUserId: parsed.currentUserId ?? null,
      realtimeUrl: parsed.realtimeUrl ?? null,
      users: parsed.users,
      posts: parsed.posts,
      stories: Array.isArray(parsed.stories) ? parsed.stories : [],
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : [],
      conversations: Array.isArray(parsed.conversations)
        ? parsed.conversations
        : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    };
  } catch {
    return null;
  }
}

export function writeBootstrapCache(
  data: Omit<CachedBootstrapSnapshot, "savedAt">
): void {
  if (typeof window === "undefined") return;
  try {
    // Keep cached snapshot compact so localStorage reads/writes stay fast
    const compact: CachedBootstrapSnapshot = {
      savedAt: Date.now(),
      currentUserId: data.currentUserId,
      realtimeUrl: data.realtimeUrl ?? null,
      users: data.users.slice(0, 100),
      posts: data.posts.slice(0, 40),
      stories: (data.stories ?? []).slice(0, 60),
      comments: data.comments.slice(0, 120),
      notifications: data.currentUserId ? data.notifications.slice(0, 40) : [],
      conversations: data.currentUserId ? data.conversations.slice(0, 30) : [],
      messages: data.currentUserId ? data.messages.slice(-150) : [],
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearBootstrapCache(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
