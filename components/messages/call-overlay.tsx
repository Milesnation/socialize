"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Button } from "@/components/ui/button";
import { AgoraCallEngine } from "@/components/messages/agora-call-engine";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { useSocialStore } from "@/components/providers/social-store";
import { cn } from "@/lib/utils";

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function CallOverlay() {
  const { currentUser } = useSocialStore();
  const {
    activeCall,
    acceptIncomingCall,
    declineIncomingCall,
    endActiveCall,
    markCallConnected,
    toggleCallMic,
    toggleCallCamera,
    toggleCallSpeaker,
    setCallMinimized,
  } = useMessengerStore();

  const [elapsedSec, setElapsedSec] = useState(0);
  const [localContainer, setLocalContainer] = useState<HTMLDivElement | null>(
    null
  );
  const [remoteContainer, setRemoteContainer] = useState<HTMLDivElement | null>(
    null
  );
  const [agoraState, setAgoraState] = useState({
    remoteJoined: false,
    remoteHasVideo: false,
    localHasVideo: false,
    connectionLabel: "Connecting…",
  });

  const handleAgoraStateChange = useCallback(
    (next: {
      remoteJoined: boolean;
      remoteHasVideo: boolean;
      localHasVideo: boolean;
      connectionLabel: string;
    }) => {
      setAgoraState(next);
    },
    []
  );

  const startedAtMs = activeCall?.startedAtMs ?? null;

  useEffect(() => {
    if (!startedAtMs) return;
    const tick = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    }, 1000);
    return () => {
      clearInterval(tick);
      setElapsedSec(0);
    };
  }, [startedAtMs]);

  if (!activeCall) return null;

  const hasLiveAgora = Boolean(
    activeCall.agoraAppId &&
      activeCall.agoraToken &&
      activeCall.channelName &&
      activeCall.agoraUid &&
      (activeCall.direction === "outgoing" || activeCall.phase === "active")
  );

  const engineNode = hasLiveAgora ? (
    <AgoraCallEngine
      key={activeCall.callId}
      appId={activeCall.agoraAppId!}
      channelName={activeCall.channelName!}
      token={activeCall.agoraToken!}
      uid={activeCall.agoraUid!}
      callType={activeCall.type}
      micMuted={activeCall.micMuted}
      cameraOff={activeCall.cameraOff}
      speakerMuted={activeCall.speakerMuted}
      localVideoContainer={localContainer}
      remoteVideoContainer={remoteContainer}
      onRemoteJoined={markCallConnected}
      onRemoteStateChange={handleAgoraStateChange}
    />
  ) : null;

  // 1. Incoming Call Floating Banner (appears anywhere in the app via Neon Realtime!)
  if (activeCall.direction === "incoming" && activeCall.phase === "ringing") {
    return (
      <div className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm animate-in fade-in slide-in-from-top-4 sm:inset-x-auto sm:right-5 sm:top-20 sm:w-[360px]">
        <div className="rounded-3xl border border-primary/30 bg-black/95 p-5 text-white shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-3.5">
            <div className="relative">
              <span className="absolute -inset-1.5 animate-ping rounded-full bg-primary/40" />
              <UserAvatar
                src={activeCall.peer.avatarUrl}
                name={activeCall.peer.name}
                size="lg"
                className="relative ring-2 ring-primary"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold">
                {activeCall.peer.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-sky-300">
                {activeCall.type === "VIDEO" ? (
                  <Video className="size-3.5" />
                ) : (
                  <Phone className="size-3.5" />
                )}
                Incoming {activeCall.type === "VIDEO" ? "Video" : "Audio"} Call…
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              onClick={() => void declineIncomingCall()}
              className="h-10 rounded-full bg-rose-600 font-semibold text-white hover:bg-rose-500"
            >
              <PhoneOff className="size-4" />
              Decline
            </Button>
            <Button
              type="button"
              onClick={() => void acceptIncomingCall()}
              className="h-10 rounded-full bg-emerald-500 font-semibold text-white hover:bg-emerald-400"
            >
              {activeCall.type === "VIDEO" ? (
                <Video className="size-4" />
              ) : (
                <Phone className="size-4" />
              )}
              Accept
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Minimized Floating Picture-in-Picture Call Pill (keeps Agora audio/video alive!)
  if (activeCall.minimized) {
    return (
      <>
        {engineNode}
        <div className="fixed right-4 bottom-5 z-50 md:bottom-6">
          <div className="flex items-center gap-3 rounded-full border border-white/15 bg-black/95 py-2 pl-2 pr-2.5 text-white shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setCallMinimized(false)}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="relative">
                <UserAvatar
                  src={activeCall.peer.avatarUrl}
                  name={activeCall.peer.name}
                  size="sm"
                />
                <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-black" />
              </div>
              <div className="pr-1">
                <p className="max-w-[110px] truncate text-xs font-bold">
                  {activeCall.peer.name}
                </p>
                <p className="font-mono text-[10px] text-emerald-300 tabular-nums">
                  {activeCall.phase === "active"
                    ? formatTimer(elapsedSec)
                    : "Ringing…"}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={toggleCallMic}
              aria-label={activeCall.micMuted ? "Unmute" : "Mute"}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-full transition-colors",
                activeCall.micMuted
                  ? "bg-white text-black"
                  : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {activeCall.micMuted ? (
                <MicOff className="size-3.5" />
              ) : (
                <Mic className="size-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setCallMinimized(false)}
              aria-label="Expand call"
              className="inline-flex size-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Maximize2 className="size-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void endActiveCall()}
              aria-label="End call"
              className="inline-flex size-8 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500"
            >
              <PhoneOff className="size-3.5" />
            </button>
          </div>
        </div>
      </>
    );
  }

  // 3. Full Active / Outgoing Audio or Video Call Stage
  const isVideoMode = activeCall.type === "VIDEO";
  const peerDeparted =
    hasLiveAgora &&
    !agoraState.remoteJoined &&
    agoraState.connectionLabel === "Peer left";
  const connectionInterrupted =
    hasLiveAgora && agoraState.connectionLabel === "Connection interrupted";

  return (
    <>
      {engineNode}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6">
        <div className="relative flex h-[min(86dvh,680px)] w-full max-w-[820px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#050608] text-white shadow-2xl">
          {/* Remote HD Video Canvas (when peer publishes video) */}
          {isVideoMode && (
            <div
              ref={setRemoteContainer}
              className={cn(
                "absolute inset-0 z-0 transition-opacity duration-300",
                agoraState.remoteHasVideo ? "opacity-100" : "opacity-0"
              )}
            />
          )}

          {/* Ambient glow when remote video is off */}
          {!agoraState.remoteHasVideo && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(29,155,240,0.22),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(14,165,233,0.14),transparent_55%)]"
            />
          )}

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-end px-5 py-4">
            <button
              type="button"
              onClick={() => setCallMinimized(true)}
              aria-label="Minimize call"
              className="inline-flex size-9 items-center justify-center rounded-full border border-white/10 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-white/20"
            >
              <Minimize2 className="size-4" />
            </button>
          </div>

          {/* Center Stage */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
            {!agoraState.remoteHasVideo && (
              <>
                <div className="relative">
                  {activeCall.phase !== "active" && (
                    <span className="absolute -inset-4 animate-ping rounded-full bg-primary/30" />
                  )}
                  {activeCall.phase === "active" && !isVideoMode && (
                    <span className="absolute -inset-3 animate-pulse rounded-full bg-sky-400/20" />
                  )}
                  <UserAvatar
                    src={activeCall.peer.avatarUrl}
                    name={activeCall.peer.name}
                    size="xl"
                    className="relative size-28 ring-4 ring-white/15 sm:size-32"
                  />
                </div>

                <h2 className="mt-5 text-2xl font-bold tracking-tight">
                  {activeCall.peer.name}
                </h2>
                <p className="mt-1 text-sm text-white/70">
                  @{activeCall.peer.username}
                </p>
              </>
            )}

            <p
              className={cn(
                "inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/55 px-4 py-1.5 font-mono text-xs font-semibold tabular-nums text-sky-200 backdrop-blur-md",
                agoraState.remoteHasVideo ? "mt-auto mb-3" : "mt-3"
              )}
            >
              <span
                className={cn(
                  "size-2 rounded-full",
                  connectionInterrupted
                    ? "bg-rose-400"
                    : peerDeparted
                    ? "animate-pulse bg-amber-400"
                    : activeCall.phase === "active" || agoraState.remoteJoined
                    ? "bg-emerald-400"
                    : "animate-pulse bg-amber-400"
                )}
              />
              {activeCall.phase === "active"
                ? peerDeparted
                  ? `${formatTimer(elapsedSec)} · Peer left`
                  : connectionInterrupted
                  ? `${formatTimer(elapsedSec)} · Connection interrupted`
                  : formatTimer(elapsedSec)
                : connectionInterrupted
                ? "Connection interrupted"
                : activeCall.phase === "connecting"
                ? "Connecting…"
                : "Ringing…"}
            </p>

            {/* Picture-in-Picture Local Self Camera Preview */}
            {isVideoMode && (
              <div className="absolute right-4 bottom-4 h-36 w-28 overflow-hidden rounded-2xl border border-white/20 bg-zinc-950 shadow-xl sm:h-44 sm:w-36">
                <div
                  ref={setLocalContainer}
                  className={cn(
                    "size-full scale-x-[-1]",
                    !activeCall.cameraOff && agoraState.localHasVideo
                      ? "block"
                      : "hidden"
                  )}
                />
                {(activeCall.cameraOff || !agoraState.localHasVideo) && (
                  <div className="flex size-full flex-col items-center justify-center gap-1.5 bg-zinc-950 p-2">
                    <UserAvatar
                      src={currentUser?.avatarUrl}
                      name={currentUser?.name ?? "You"}
                      size="md"
                    />
                    <span className="text-[10px] font-medium text-white/70">
                      {activeCall.cameraOff ? "Camera off" : "Starting cam…"}
                    </span>
                  </div>
                )}
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold">
                  You
                </span>
              </div>
            )}
          </div>

          {/* Bottom Control Dock */}
          <div className="relative z-10 flex items-center justify-center gap-3 pb-7 pt-4">
            <button
              type="button"
              onClick={toggleCallMic}
              aria-label={
                activeCall.micMuted ? "Unmute microphone" : "Mute microphone"
              }
              className={cn(
                "inline-flex size-12 items-center justify-center rounded-full backdrop-blur-md transition-[background-color,color,transform] active:scale-95",
                activeCall.micMuted
                  ? "bg-white text-black"
                  : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {activeCall.micMuted ? (
                <MicOff className="size-5" />
              ) : (
                <Mic className="size-5" />
              )}
            </button>

            {isVideoMode && (
              <button
                type="button"
                onClick={toggleCallCamera}
                aria-label={
                  activeCall.cameraOff ? "Turn camera on" : "Turn camera off"
                }
                className={cn(
                  "inline-flex size-12 items-center justify-center rounded-full backdrop-blur-md transition-[background-color,color,transform] active:scale-95",
                  activeCall.cameraOff
                    ? "bg-white text-black"
                    : "bg-white/15 text-white hover:bg-white/25"
                )}
              >
                {activeCall.cameraOff ? (
                  <VideoOff className="size-5" />
                ) : (
                  <Video className="size-5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleCallSpeaker}
              aria-label={
                activeCall.speakerMuted ? "Unmute speaker" : "Mute speaker"
              }
              className={cn(
                "inline-flex size-12 items-center justify-center rounded-full backdrop-blur-md transition-[background-color,color,transform] active:scale-95",
                activeCall.speakerMuted
                  ? "bg-white text-black"
                  : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {activeCall.speakerMuted ? (
                <VolumeX className="size-5" />
              ) : (
                <Volume2 className="size-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void endActiveCall()}
              aria-label="End call"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-rose-600 px-6 text-sm font-bold text-white shadow-lg shadow-rose-600/35 transition-transform hover:bg-rose-500 active:scale-95"
            >
              <PhoneOff className="size-5" />
              <span>End</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
