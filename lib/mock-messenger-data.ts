import { CURRENT_USER_ID, INITIAL_USERS, MOCK_BASELINE_MS } from "@/lib/mock-data";
import type { ConversationDTO, MessageDTO } from "@/lib/types";

const minsAgo = (m: number) =>
  new Date(MOCK_BASELINE_MS - m * 60 * 1000).toISOString();
const hoursAgo = (h: number) =>
  new Date(MOCK_BASELINE_MS - h * 60 * 60 * 1000).toISOString();

const pickPeer = (id: string) => {
  const u = INITIAL_USERS.find((user) => user.id === id)!;
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    avatarUrl: u.avatarUrl,
    location: u.location,
  };
};

export const QUICK_REACTION_EMOJIS = ["❤️", "😂", "😮", "🔥", "👍", "🙌"] as const;

export const INITIAL_CONVERSATIONS: ConversationDTO[] = [
  {
    id: "conv_elena",
    participant: pickPeer("usr_devon"),
    status: "ACCEPTED",
    isOnline: true,
    isTyping: false,
    unreadCount: 0,
    lastMessageAt: minsAgo(3),
  },
  {
    id: "conv_nina",
    participant: pickPeer("usr_nina"),
    status: "ACCEPTED",
    isOnline: true,
    isTyping: false,
    unreadCount: 2,
    lastMessageAt: minsAgo(11),
  },
  {
    id: "conv_claire",
    participant: pickPeer("usr_claire"),
    status: "ACCEPTED",
    isOnline: false,
    isTyping: false,
    unreadCount: 0,
    lastMessageAt: hoursAgo(3),
  },
  {
    id: "conv_tessa_req",
    participant: pickPeer("usr_tomas"),
    status: "REQUEST",
    isOnline: true,
    isTyping: false,
    unreadCount: 1,
    lastMessageAt: minsAgo(19),
  },
  {
    id: "conv_hana_req",
    participant: pickPeer("usr_kenji"),
    status: "REQUEST",
    isOnline: false,
    isTyping: false,
    unreadCount: 1,
    lastMessageAt: hoursAgo(2),
  },
];

export const INITIAL_MESSAGES: MessageDTO[] = [
  // Elena Brooks (Primary)
  {
    id: "msg_1",
    conversationId: "conv_elena",
    senderId: "usr_devon",
    type: "TEXT",
    content:
      "Hey Maya! Just exported the new lavender glass sphere renders for the headphones post — want a quick look before I share the full breakdown?",
    reactions: [{ emoji: "🔥", userIds: [CURRENT_USER_ID] }],
    createdAt: minsAgo(34),
    status: "read",
  },
  {
    id: "msg_2",
    conversationId: "conv_elena",
    senderId: CURRENT_USER_ID,
    type: "TEXT",
    content:
      "Yes please!! The lighting on your last drop was unreal. Drop it here or let's jump on a quick video call.",
    reactions: [{ emoji: "❤️", userIds: ["usr_devon"] }],
    createdAt: minsAgo(31),
    status: "read",
  },
  {
    id: "msg_3",
    conversationId: "conv_elena",
    senderId: "usr_devon",
    type: "CALL_EVENT",
    content: null,
    callType: "VIDEO",
    callStatus: "COMPLETED",
    callDurationSec: 378,
    reactions: [],
    createdAt: minsAgo(22),
    status: "read",
  },
  {
    id: "msg_4",
    conversationId: "conv_elena",
    senderId: "usr_devon",
    type: "VOICE",
    content: null,
    mediaUrl: null,
    audioDurationSec: 18,
    audioWaveform: [
      24, 42, 68, 52, 85, 92, 64, 48, 76, 95, 72, 58, 40, 82, 88, 60, 44, 70,
      90, 56, 38, 62, 74, 48, 30, 22,
    ],
    reactions: [
      { emoji: "❤️", userIds: [CURRENT_USER_ID] },
      { emoji: "🔥", userIds: [CURRENT_USER_ID] },
    ],
    createdAt: minsAgo(9),
    status: "read",
  },
  {
    id: "msg_5",
    conversationId: "conv_elena",
    senderId: "usr_devon",
    type: "IMAGE",
    content: "Here is the final hero frame we picked on the call!",
    mediaUrl: "/images/post-studio-3d.jpg",
    reactions: [{ emoji: "😮", userIds: [CURRENT_USER_ID] }],
    createdAt: minsAgo(3),
    status: "read",
  },

  // Nina Alvarez (Primary, 2 unread)
  {
    id: "msg_6",
    conversationId: "conv_nina",
    senderId: "usr_nina",
    type: "IMAGE",
    content: "Look at the blue reflection we caught downtown this afternoon!",
    mediaUrl: "/images/post-city-friends.jpg",
    reactions: [{ emoji: "❤️", userIds: [CURRENT_USER_ID] }],
    createdAt: minsAgo(15),
    status: "delivered",
  },
  {
    id: "msg_7",
    conversationId: "conv_nina",
    senderId: "usr_nina",
    type: "VOICE",
    content: null,
    mediaUrl: null,
    audioDurationSec: 12,
    audioWaveform: [
      30, 54, 78, 86, 62, 46, 80, 94, 70, 52, 66, 84, 58, 40, 74, 88, 64, 42,
      36, 52, 44, 28,
    ],
    reactions: [],
    createdAt: minsAgo(12),
    status: "delivered",
  },
  {
    id: "msg_8",
    conversationId: "conv_nina",
    senderId: "usr_nina",
    type: "TEXT",
    content: "Free for a quick audio catch-up after 4pm?",
    reactions: [],
    createdAt: minsAgo(11),
    status: "delivered",
  },

  // Claire Bennett (Primary)
  {
    id: "msg_9",
    conversationId: "conv_claire",
    senderId: "usr_claire",
    type: "CALL_EVENT",
    content: null,
    callType: "AUDIO",
    callStatus: "COMPLETED",
    callDurationSec: 215,
    reactions: [],
    createdAt: hoursAgo(3.2),
    status: "read",
  },
  {
    id: "msg_10",
    conversationId: "conv_claire",
    senderId: CURRENT_USER_ID,
    type: "TEXT",
    content: "Thanks for the Plus Jakarta Sans pairing tips — it tightened the whole feed!",
    reactions: [{ emoji: "🙌", userIds: ["usr_claire"] }],
    createdAt: hoursAgo(3),
    status: "read",
  },

  // Tessa Lind (Message Request)
  {
    id: "msg_11",
    conversationId: "conv_tessa_req",
    senderId: "usr_tomas",
    type: "TEXT",
    content:
      "Hi Maya! Loved your post on Socialize's layout rhythm. Would love to swap notes on real-time WebSocket latency whenever you have a minute.",
    reactions: [],
    createdAt: minsAgo(19),
    status: "delivered",
  },

  // Hana Sato (Message Request)
  {
    id: "msg_12",
    conversationId: "conv_hana_req",
    senderId: "usr_kenji",
    type: "TEXT",
    content:
      "Hey! Quick question — what pour-over dripper is on your oak desk in this morning's photo?",
    reactions: [],
    createdAt: hoursAgo(2),
    status: "delivered",
  },
];

export const SIMULATED_REPLIES = [
  "Just got this in real time! That sounds awesome — let's do it 🙌",
  "Love that idea. Want to jump on a quick audio or video call to finalize?",
  "Totally agree! I'll send over a voice note with the details in a sec.",
  "Haha yesss, the instant updates feel super snappy!",
];
