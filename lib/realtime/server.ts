import "server-only";
import { createRealtime, rawSql } from "@neon/realtime/server";

function getDatabaseName(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return "neondb";
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

export const realtime = createRealtime({
  secret: process.env.NEON_REALTIME_SECRET!,
  db: getDatabaseName(),
  debugMode: process.env.NODE_ENV !== "production",
});

export interface LivePostRow {
  id: string;
  author_id: string;
  content: string | null;
  created_at: string;
  edited_at: string | null;
  author_name: string;
  author_username: string;
  author_avatar_url: string | null;
  author_location: string | null;
}

export interface LiveNotificationRow {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: string;
  post_id: string | null;
  comment_id: string | null;
  conversation_id: string | null;
  read: boolean;
  created_at: string;
}

export interface LiveMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  type: string;
  content: string | null;
  media_url: string | null;
  media_key: string | null;
  audio_duration_sec: number | null;
  created_at: string;
}

export interface LiveCallRow {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  channel_name: string;
  type: string;
  status: string;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  caller_name: string;
  caller_username: string;
  caller_avatar_url: string | null;
}

export interface LiveTypingRow {
  conversation_id: string;
  user_id: string;
  typing_until: string | null;
}

export interface LiveStoryRow {
  id: string;
  author_id: string;
  created_at: string;
  expires_at: string;
}

/**
 * Deterministic read-only live SQL query for the global feed (newest 50 posts).
 */
export function liveGlobalFeedQuery() {
  return rawSql<LivePostRow>(
    `SELECT
       p."id" AS id,
       p."authorId" AS author_id,
       p."content" AS content,
       p."createdAt" AS created_at,
       p."editedAt" AS edited_at,
       u."name" AS author_name,
       u."username" AS author_username,
       u."avatarUrl" AS author_avatar_url,
       u."location" AS author_location
     FROM "Post" p
     INNER JOIN "User" u ON u."id" = p."authorId"
     ORDER BY p."createdAt" DESC, p."id" DESC
     LIMIT 50`
  );
}

/**
 * Authorized live SQL query for a signed-in user's notifications.
 */
export function liveNotificationsQuery(recipientId: string) {
  return rawSql<LiveNotificationRow>(
    `SELECT
       n."id" AS id,
       n."recipientId" AS recipient_id,
       n."actorId" AS actor_id,
       n."type"::text AS type,
       n."postId" AS post_id,
       n."commentId" AS comment_id,
       n."conversationId" AS conversation_id,
       n."read" AS read,
       n."createdAt" AS created_at
     FROM "Notification" n
     WHERE n."recipientId" = $1
     ORDER BY n."createdAt" DESC, n."id" DESC
     LIMIT 50`,
    [recipientId]
  );
}

/**
 * Authorized live SQL query for the latest messages across all conversations
 * a signed-in user belongs to.
 */
export function liveUserMessagesQuery(userId: string) {
  return rawSql<LiveMessageRow>(
    `SELECT
       m."id" AS id,
       m."conversationId" AS conversation_id,
       m."senderId" AS sender_id,
       m."type"::text AS type,
       m."content" AS content,
       m."mediaUrl" AS media_url,
       m."mediaKey" AS media_key,
       m."audioDurationSec" AS audio_duration_sec,
       m."createdAt" AS created_at
     FROM "Message" m
     INNER JOIN "ConversationParticipant" cp
       ON cp."conversationId" = m."conversationId"
     WHERE cp."userId" = $1
     ORDER BY m."createdAt" DESC, m."id" DESC
     LIMIT 50`,
    [userId]
  );
}

/**
 * Authorized live SQL query for messages in a conversation the user belongs to.
 */
export function liveConversationMessagesQuery(
  conversationId: string,
  userId: string
) {
  return rawSql<LiveMessageRow>(
    `SELECT
       m."id" AS id,
       m."conversationId" AS conversation_id,
       m."senderId" AS sender_id,
       m."type"::text AS type,
       m."content" AS content,
       m."mediaUrl" AS media_url,
       m."mediaKey" AS media_key,
       m."audioDurationSec" AS audio_duration_sec,
       m."createdAt" AS created_at
     FROM "Message" m
     INNER JOIN "ConversationParticipant" cp
       ON cp."conversationId" = m."conversationId"
     WHERE cp."userId" = $1 AND m."conversationId" = $2
     ORDER BY m."createdAt" ASC, m."id" ASC
     LIMIT 100`,
    [userId, conversationId]
  );
}

/**
 * Authorized live SQL query for real-time incoming & active Agora call signaling.
 * Formats Prisma TIMESTAMP WITHOUT TIME ZONE explicitly as UTC ISO-8601 strings
 * so browser timezones never shift startedAt / answeredAt / endedAt.
 */
export function liveUserCallsQuery(userId: string) {
  return rawSql<LiveCallRow>(
    `SELECT
       cs."id" AS id,
       cs."conversationId" AS conversation_id,
       cs."callerId" AS caller_id,
       cs."calleeId" AS callee_id,
       cs."channelName" AS channel_name,
       cs."type"::text AS type,
       cs."status"::text AS status,
       to_char(cs."startedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS started_at,
       to_char(cs."answeredAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS answered_at,
       to_char(cs."endedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ended_at,
       u."name" AS caller_name,
       u."username" AS caller_username,
       u."avatarUrl" AS caller_avatar_url
     FROM "CallSession" cs
     INNER JOIN "User" u ON u."id" = cs."callerId"
     WHERE cs."calleeId" = $1 OR cs."callerId" = $1
     ORDER BY cs."startedAt" DESC, cs."id" DESC
     LIMIT 10`,
    [userId]
  );
}

/**
 * Authorized live SQL query for real-time peer typing indicators across the user's chats.
 * Formats typingUntil explicitly as UTC ISO-8601 text to avoid local-timezone drift.
 */
export function liveUserTypingQuery(userId: string) {
  return rawSql<LiveTypingRow>(
    `SELECT
       peer."conversationId" AS conversation_id,
       peer."userId" AS user_id,
       to_char(peer."typingUntil", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS typing_until
     FROM "ConversationParticipant" mine
     INNER JOIN "ConversationParticipant" peer
       ON peer."conversationId" = mine."conversationId"
      AND peer."userId" <> mine."userId"
     WHERE mine."userId" = $1`,
    [userId]
  );
}

/**
 * Deterministic read-only live SQL query for the latest stories.
 * Clients filter to stories whose expires_at is in the future.
 */
export function liveStoriesQuery() {
  return rawSql<LiveStoryRow>(
    `SELECT
       s."id" AS id,
       s."authorId" AS author_id,
       to_char(s."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at,
       to_char(s."expiresAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS expires_at
     FROM "Story" s
     ORDER BY s."createdAt" DESC, s."id" DESC
     LIMIT 80`
  );
}
