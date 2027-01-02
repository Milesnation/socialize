"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Lock,
  MessageCircle,
  Mic,
  MoreVertical,
  Phone,
  PhoneIncoming,
  Search,
  Send,
  SquarePen,
  User as UserIcon,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MessageBubble } from "@/components/messages/message-bubble";
import { VoiceNoteRecorder } from "@/components/messages/voice-note-recorder";
import { POST_ASPECT_PRESETS } from "@/lib/crop-presets";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { useNow } from "@/lib/hooks/use-now";
import { formatPostTimestamp } from "@/lib/format";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import { cn } from "@/lib/utils";

const ImageCropDialog = dynamic(
  () =>
    import("@/components/ui/image-crop-dialog").then((m) => m.ImageCropDialog),
  { ssr: false }
);

function subscribeDesktopBreakpoint(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(min-width: 768px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getDesktopSnapshot() {
  return typeof window !== "undefined"
    ? window.matchMedia("(min-width: 768px)").matches
    : false;
}

function subscribeDocumentVisibility(callback: () => void) {
  if (typeof document === "undefined") return () => {};
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}

function getDocumentVisibleSnapshot() {
  return typeof document !== "undefined"
    ? document.visibilityState === "visible"
    : true;
}

export function MessengerWorkspace() {
  const { currentUser, users, isAuthenticated, openAuthModal } =
    useSocialStore();
  const nowMs = useNow(60_000);
  const {
    conversations,
    activeConversationId,
    setActiveConversationId,
    requestsCount,
    getMessagesForConversation,
    getLastMessageForConversation,
    loadConversationMessages,
    openConversationWithUser,
    markConversationRead,
    acceptMessageRequest,
    declineMessageRequest,
    sendTextMessage,
    sendVoiceNote,
    notifyTyping,
    startCall,
    simulateIncomingCall,
  } = useMessengerStore();

  const [folder, setFolder] = useState<"primary" | "requests">("primary");
  const [search, setSearch] = useState("");
  const [draftText, setDraftText] = useState("");
  const [draftImage, setDraftImage] = useState<{ url: string; key: string } | null>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations]
  );

  // Load full message history on demand when opening a conversation
  useEffect(() => {
    if (!activeConversationId || !isAuthenticated) return;
    void loadConversationMessages(activeConversationId);
  }, [activeConversationId, isAuthenticated, loadConversationMessages]);

  const threadMessages = useMemo(
    () =>
      activeConversation
        ? getMessagesForConversation(activeConversation.id)
        : [],
    [activeConversation, getMessagesForConversation]
  );

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations
      .filter((c) =>
        folder === "primary" ? c.status === "ACCEPTED" : c.status === "REQUEST"
      )
      .filter(
        (c) =>
          !q ||
          c.participant.name.toLowerCase().includes(q) ||
          c.participant.username.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt).getTime() -
          new Date(a.lastMessageAt).getTime()
      );
  }, [conversations, folder, search]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadMessages.length, activeConversation?.isTyping]);

  const isDesktop = useSyncExternalStore(
    subscribeDesktopBreakpoint,
    getDesktopSnapshot,
    () => false
  );
  const isDocumentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    getDocumentVisibleSnapshot,
    () => true
  );

  // Auto-clear unread badge in real time only when the active thread and document are visible
  useEffect(() => {
    if (!activeConversation || activeConversation.unreadCount <= 0) return;
    if (!isDocumentVisible) return;
    if (isDesktop || mobileShowThread) {
      markConversationRead(activeConversation.id);
    }
  }, [
    activeConversation,
    isDesktop,
    isDocumentVisible,
    markConversationRead,
    mobileShowThread,
  ]);

  if (!isAuthenticated || !currentUser) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Sign in to open Messages
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Send instant DMs, drop voice notes with reactions, and start HD audio &amp; video calls.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal("sign-in", "open Messages")}
          className={cn(
            buttonVariants({ variant: "default" }),
            "mt-5 rounded-full px-6 font-semibold"
          )}
        >
          Sign In
        </button>
      </div>
    );
  }

  const selectConversation = (convId: string) => {
    setActiveConversationId(convId);
    markConversationRead(convId);
    setMobileShowThread(true);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Photo must be 20 MB or smaller.");
      return;
    }
    setPendingPhotoFile(file);
  };

  const handlePhotoCropConfirm = async (croppedFile: File) => {
    setPendingPhotoFile(null);
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadFileToNeonStorage(croppedFile, "messages");
      setDraftImage(uploaded);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation) return;
    if (!draftText.trim() && !draftImage) return;
    await sendTextMessage(
      activeConversation.id,
      draftText,
      draftImage?.url ?? null,
      draftImage?.key ?? null
    );
    setDraftText("");
    setDraftImage(null);
  };

  const isRequest = activeConversation?.status === "REQUEST";

  return (
    <>
      <div className="surface-card flex h-[calc(100dvh-8.25rem)] min-h-[500px] overflow-hidden md:h-[calc(100dvh-6.25rem)]">
        {/* LEFT PANE: Conversations List */}
        <section
          aria-label="Conversations"
          className={cn(
            "flex w-full shrink-0 flex-col border-r border-border/80 md:w-[310px] lg:w-[330px]",
            mobileShowThread && "hidden md:flex"
          )}
        >
          {/* Inbox Header */}
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <div>
              <h1 className="text-lg font-bold text-foreground">Messages</h1>
              <p className="text-[11px] text-muted-foreground">
                Real-time DMs · Voice Notes · Calls
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setNewChatOpen(true)}
              aria-label="New message"
              className="size-9 rounded-xl bg-muted/65 text-foreground hover:bg-muted"
            >
              <SquarePen className="size-4" />
            </Button>
          </div>

          {/* Search Input */}
          <div className="px-4 pb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                id="messenger-search"
                name="messengerSearch"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="h-9 w-full rounded-xl bg-muted/70 pl-8.5 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Primary / Requests Folder Tabs */}
          <div
            role="tablist"
            aria-label="Message folders"
            className="grid grid-cols-2 border-b border-border/80 px-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={folder === "primary"}
              onClick={() => setFolder("primary")}
              className={cn(
                "relative pb-2.5 text-xs font-semibold transition-colors",
                folder === "primary"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Primary
              {folder === "primary" && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={folder === "requests"}
              onClick={() => setFolder("requests")}
              className={cn(
                "relative pb-2.5 text-xs font-semibold transition-colors",
                folder === "requests"
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Requests
              {requestsCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/15 px-1 text-[10px] font-bold tabular-nums text-primary">
                  {requestsCount}
                </span>
              )}
              {folder === "requests" && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />
              )}
            </button>
          </div>

          {/* Conversation Rows */}
          <div className="flex-1 overflow-y-auto p-2">
            {filteredConversations.length > 0 ? (
              <div className="flex flex-col gap-1">
                {filteredConversations.map((conv) => {
                  const last = getLastMessageForConversation(conv.id);
                  const isSelected = conv.id === activeConversation?.id;

                  let preview = "No messages yet";
                  if (conv.isTyping) preview = "Typing...";
                  else if (last) {
                    if (last.type === "VOICE") preview = "Voice note";
                    else if (last.type === "IMAGE")
                      preview = last.content || "Sent a photo";
                    else if (last.type === "CALL_EVENT") {
                      preview =
                        last.callType === "VIDEO" ? "Video call" : "Audio call";
                    } else {
                      preview = last.content ?? "";
                    }
                  }

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => selectConversation(conv.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors",
                        isSelected
                          ? "bg-accent/80 dark:bg-accent/55"
                          : "hover:bg-muted/65"
                      )}
                    >
                      <div className="relative shrink-0">
                        <UserAvatar
                          src={conv.participant.avatarUrl}
                          name={conv.participant.name}
                          size="md"
                        />
                        {conv.isOnline && (
                          <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex min-w-0 items-center gap-1 text-sm font-bold text-foreground">
                            <span className="truncate">
                              {conv.participant.name}
                            </span>
                            <VerifiedBadge
                              verified={conv.participant.isVerified}
                              size="xs"
                            />
                          </p>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatPostTimestamp(conv.lastMessageAt, nowMs)}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={cn(
                              "flex items-center gap-1 truncate text-xs",
                              conv.isTyping
                                ? "font-semibold text-primary"
                                : conv.unreadCount > 0
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground"
                            )}
                          >
                            {!conv.isTyping && last?.type === "VOICE" && (
                              <Mic className="size-3 shrink-0 text-primary" />
                            )}
                            <span className="truncate">{preview}</span>
                          </p>

                          {conv.unreadCount > 0 && (
                            <span className="flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold tabular-nums text-primary-foreground">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <MessageCircle className="size-8 text-muted-foreground/50" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  {folder === "requests" ? "No message requests" : "No chats found"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Start a conversation with anyone on Socialize.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: Active Chat Thread */}
        <section
          aria-label="Active conversation"
          className={cn(
            "flex min-w-0 flex-1 flex-col bg-card",
            !mobileShowThread && "hidden md:flex"
          )}
        >
          {activeConversation ? (
            <>
              {/* Thread Header */}
              <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    className="inline-flex size-8 items-center justify-center rounded-full text-foreground hover:bg-muted md:hidden"
                  >
                    <ArrowLeft className="size-4" />
                  </button>

                  <Link
                    href={`/profile/${activeConversation.participant.username}`}
                    className="relative shrink-0"
                  >
                    <UserAvatar
                      src={activeConversation.participant.avatarUrl}
                      name={activeConversation.participant.name}
                      size="md"
                    />
                    {activeConversation.isOnline && (
                      <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                    )}
                  </Link>

                  <div className="min-w-0">
                    <Link
                      href={`/profile/${activeConversation.participant.username}`}
                      className="flex items-center gap-1 text-sm font-bold text-foreground hover:text-primary"
                    >
                      <span className="truncate">
                        {activeConversation.participant.name}
                      </span>
                      <VerifiedBadge
                        verified={activeConversation.participant.isVerified}
                        size="xs"
                      />
                    </Link>
                    <p
                      className={cn(
                        "truncate text-xs",
                        activeConversation.isTyping
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {activeConversation.isTyping
                        ? "typing..."
                        : activeConversation.isOnline
                        ? "Active now"
                        : `@${activeConversation.participant.username}`}
                    </p>
                  </div>
                </div>

                {/* Audio Call, Video Call & Options */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isRequest}
                    onClick={() => startCall(activeConversation.id, "AUDIO")}
                    aria-label="Start audio call"
                    title={
                      isRequest
                        ? "Accept message request to unlock audio calls"
                        : "Start audio call"
                    }
                    className="size-9 rounded-full bg-muted/65 text-foreground hover:bg-accent hover:text-primary disabled:opacity-40"
                  >
                    <Phone className="size-[17px]" />
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isRequest}
                    onClick={() => startCall(activeConversation.id, "VIDEO")}
                    aria-label="Start video call"
                    title={
                      isRequest
                        ? "Accept message request to unlock video calls"
                        : "Start video call"
                    }
                    className="size-9 rounded-full bg-muted/65 text-foreground hover:bg-accent hover:text-primary disabled:opacity-40"
                  >
                    <Video className="size-[17px]" />
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Chat options"
                          className="size-9 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                        />
                      }
                    >
                      <MoreVertical className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 rounded-xl p-1">
                      <DropdownMenuItem
                        render={
                          <Link
                            href={`/profile/${activeConversation.participant.username}`}
                          />
                        }
                      >
                        <UserIcon className="size-4" />
                        View profile
                      </DropdownMenuItem>
                      {!isRequest && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              simulateIncomingCall(activeConversation.id, "VIDEO")
                            }
                          >
                            <PhoneIncoming className="size-4 text-primary" />
                            Preview incoming video call
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              simulateIncomingCall(activeConversation.id, "AUDIO")
                            }
                          >
                            <PhoneIncoming className="size-4 text-emerald-500" />
                            Preview incoming audio call
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Message Request Notice Banner */}
              {isRequest && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/20 bg-accent/55 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-foreground">
                      Message Request from @{activeConversation.participant.username}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Accept to move to Primary and unlock replies plus audio/video calls.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => declineMessageRequest(activeConversation.id)}
                      className="h-8 rounded-full px-3.5 text-xs font-semibold"
                    >
                      Decline
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        acceptMessageRequest(activeConversation.id);
                        setFolder("primary");
                      }}
                      className="h-8 rounded-full px-4 text-xs font-semibold"
                    >
                      <Check className="size-3.5" />
                      Accept
                    </Button>
                  </div>
                </div>
              )}

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="flex flex-col gap-3">
                  {threadMessages.map((msg) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      peerName={activeConversation.participant.name}
                      peerAvatarUrl={activeConversation.participant.avatarUrl}
                      canCall={!isRequest}
                    />
                  ))}

                  {/* Real-time Typing Indicator Bubble */}
                  {activeConversation.isTyping && (
                    <div className="flex items-end gap-2">
                      <UserAvatar
                        src={activeConversation.participant.avatarUrl}
                        name={activeConversation.participant.name}
                        size="xs"
                      />
                      <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border/70 bg-muted/80 px-3.5 py-2.5">
                        <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                        <span className="ml-1 text-[11px] font-medium text-muted-foreground">
                          {activeConversation.participant.name.split(" ")[0]} is typing
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={threadEndRef} />
                </div>
              </div>

              {/* Draft Image Preview */}
              {draftImage && (
                <div className="border-t border-border/70 px-4 pt-2.5">
                  <div className="relative inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={draftImage.url}
                      alt="Draft attachment"
                      className="h-20 w-20 rounded-xl border border-border object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftImage(null)}
                      aria-label="Remove image"
                      className="absolute -top-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-black/80 text-white"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Chat Composer */}
              <div className="border-t border-border/80 p-3">
                {isRequest ? (
                  <p className="py-1.5 text-center text-xs text-muted-foreground">
                    Accept this request above to reply, send voice notes, or call.
                  </p>
                ) : (
                  <form
                    onSubmit={handleSendSubmit}
                    className="flex items-center gap-2"
                  >
                    {!isRecordingVoice && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleImagePick}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={uploadingPhoto}
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Attach photo"
                          className="size-9 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-primary"
                        >
                          <ImagePlus className="size-[18px]" />
                        </Button>
                      </>
                    )}

                    <VoiceNoteRecorder
                      onRecordingChange={setIsRecordingVoice}
                      onSend={(duration, waveform, url, key) => {
                        void sendVoiceNote(
                          activeConversation.id,
                          duration,
                          waveform,
                          url,
                          key
                        );
                      }}
                    />

                    {!isRecordingVoice && (
                      <>
                        <input
                          id="messenger-input"
                          name="message"
                          type="text"
                          value={draftText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftText(val);
                            notifyTyping(
                              activeConversation.id,
                              val.trim().length > 0
                            );
                          }}
                          onBlur={() =>
                            notifyTyping(activeConversation.id, false)
                          }
                          placeholder={`Message ${activeConversation.participant.name.split(" ")[0]}...`}
                          maxLength={2000}
                          className="h-10 min-w-0 flex-1 rounded-full border border-border/80 bg-muted/55 px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/45 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
                        />

                        <Button
                          type="submit"
                          size="icon"
                          disabled={!draftText.trim() && !draftImage}
                          aria-label="Send message"
                          className="size-10 shrink-0 rounded-full shadow-sm shadow-primary/25"
                        >
                          <Send className="size-4" />
                        </Button>
                      </>
                    )}
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-accent text-primary">
                <MessageCircle className="size-7" />
              </div>
              <h2 className="mt-4 text-base font-bold text-foreground">
                Your Messages
              </h2>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Select a conversation on the left or start a new chat with voice notes, reactions, and HD calls.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => setNewChatOpen(true)}
                className="mt-4 rounded-full px-5 font-semibold"
              >
                New Message
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* New Message Dialog */}
      <Dialog open={newChatOpen} onOpenChange={setNewChatOpen}>
        <DialogContent className="sm:max-w-[400px] rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">New Message</DialogTitle>
            <DialogDescription>
              Pick someone from Socialize to open a direct conversation.
            </DialogDescription>
          </DialogHeader>
          <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
            {users
              .filter((u) => u.id !== currentUser.id)
              .map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={async () => {
                    const id = await openConversationWithUser(user.id);
                    if (id) {
                      setFolder("primary");
                      setMobileShowThread(true);
                    }
                    setNewChatOpen(false);
                  }}
                  className="flex items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-muted"
                >
                  <UserAvatar src={user.avatarUrl} name={user.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-sm font-semibold text-foreground">
                      <span className="truncate">{user.name}</span>
                      <VerifiedBadge verified={user.isVerified} size="xs" />
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{user.username}
                    </p>
                  </div>
                </button>
              ))}
          </div>
        </DialogContent>
      </Dialog>

      {pendingPhotoFile && (
        <ImageCropDialog
          file={pendingPhotoFile}
          open={Boolean(pendingPhotoFile)}
          onOpenChange={(next) => {
            if (!next) setPendingPhotoFile(null);
          }}
          title="Resize & Frame Photo"
          description="Zoom and drag to choose the exact visible area before sending."
          confirmLabel="Use Photo"
          presets={POST_ASPECT_PRESETS}
          defaultPresetId="original"
          onConfirm={handlePhotoCropConfirm}
        />
      )}
    </>
  );
}
