export interface UserProfile {
  id: string;
  username: string;
  name: string;
  email: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  createdAt: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing?: boolean;
  followsYou?: boolean;
  hideFollowers?: boolean;
  hideFollowing?: boolean;
}

export interface PostImageItem {
  id: string;
  url: string;
  fileKey: string;
  order: number;
  alt?: string;
}

export interface CommentReactionDTO {
  emoji: string;
  userIds: string[];
}

export interface CommentDTO {
  id: string;
  postId: string;
  authorId: string;
  parentId?: string | null;
  author: Pick<UserProfile, "id" | "username" | "name" | "avatarUrl">;
  content: string;
  reactions?: CommentReactionDTO[];
  createdAt: string;
  editedAt: string | null;
}

export interface PostDTO {
  id: string;
  authorId: string;
  author: Pick<UserProfile, "id" | "username" | "name" | "avatarUrl" | "location">;
  content: string | null;
  images: PostImageItem[];
  createdAt: string;
  editedAt: string | null;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  viewerHasLiked: boolean;
  viewerHasReposted: boolean;
  viewerHasBookmarked: boolean;
  repostedBy?: Pick<UserProfile, "id" | "username" | "name"> | null;
  repostedAt?: string | null;
}

export type NotificationType =
  | "FOLLOW"
  | "LIKE"
  | "COMMENT"
  | "REPOST"
  | "MESSAGE"
  | "MISSED_CALL";

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
  isFollowBack?: boolean;
  conversationId?: string | null;
  actor: Pick<UserProfile, "id" | "username" | "name" | "avatarUrl">;
  post?: {
    id: string;
    content: string | null;
    imageUrl?: string | null;
  } | null;
  comment?: {
    id: string;
    content: string;
  } | null;
}

export interface ActiveSessionDevice {
  id: string;
  device: string;
  browser: string;
  location: string;
  lastActive: string;
  isCurrent: boolean;
}

export type FeedTab = "global" | "following";

export type MessageType = "TEXT" | "IMAGE" | "VOICE" | "CALL_EVENT";
export type CallType = "AUDIO" | "VIDEO";
export type CallEventStatus = "COMPLETED" | "MISSED" | "DECLINED";
export type ConversationStatus = "ACCEPTED" | "REQUEST";

export interface MessageReactionDTO {
  emoji: string;
  userIds: string[];
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  content: string | null;
  mediaUrl?: string | null;
  audioDurationSec?: number | null;
  audioWaveform?: number[] | null;
  callType?: CallType | null;
  callStatus?: CallEventStatus | null;
  callDurationSec?: number | null;
  reactions: MessageReactionDTO[];
  createdAt: string;
  status?: "sent" | "delivered" | "read";
}

export interface ConversationDTO {
  id: string;
  participant: Pick<
    UserProfile,
    "id" | "username" | "name" | "avatarUrl" | "location"
  >;
  status: ConversationStatus;
  isOnline: boolean;
  isTyping: boolean;
  unreadCount: number;
  lastMessageAt: string;
}

export interface ActiveCallState {
  callId: string;
  conversationId: string;
  channelName?: string;
  agoraAppId?: string;
  agoraToken?: string;
  agoraUid?: string;
  peer: Pick<UserProfile, "id" | "username" | "name" | "avatarUrl">;
  type: CallType;
  direction: "outgoing" | "incoming";
  phase: "ringing" | "connecting" | "active";
  startedAtMs: number | null;
  micMuted: boolean;
  cameraOff: boolean;
  speakerMuted: boolean;
  minimized: boolean;
}

export interface StoryViewerDTO {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  viewedAt: string;
}

export interface StoryDTO {
  id: string;
  authorId: string;
  author: Pick<UserProfile, "id" | "username" | "name" | "avatarUrl">;
  mediaUrl: string | null;
  caption: string | null;
  bgGradient: string | null;
  createdAt: string;
  expiresAt: string;
  viewsCount: number;
  viewerHasViewed: boolean;
  viewers?: StoryViewerDTO[];
}
