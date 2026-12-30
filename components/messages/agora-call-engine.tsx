"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";
import type { CallType } from "@/lib/types";

interface AgoraCallEngineProps {
  appId: string;
  channelName: string;
  token: string;
  uid: string;
  callType: CallType;
  micMuted: boolean;
  cameraOff: boolean;
  speakerMuted: boolean;
  localVideoContainer: HTMLDivElement | null;
  remoteVideoContainer: HTMLDivElement | null;
  onRemoteJoined?: () => void;
  onRemoteStateChange: (state: {
    remoteJoined: boolean;
    remoteHasVideo: boolean;
    localHasVideo: boolean;
    connectionLabel: string;
  }) => void;
}

export function AgoraCallEngine({
  appId,
  channelName,
  token,
  uid,
  callType,
  micMuted,
  cameraOff,
  speakerMuted,
  localVideoContainer,
  remoteVideoContainer,
  onRemoteJoined,
  onRemoteStateChange,
}: AgoraCallEngineProps) {
  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localAudioRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoRef = useRef<ICameraVideoTrack | null>(null);
  const remoteUserRef = useRef<IAgoraRTCRemoteUser | null>(null);

  // Live refs so async Agora callbacks never read stale closures
  const localContainerRef = useRef(localVideoContainer);
  const remoteContainerRef = useRef(remoteVideoContainer);
  const speakerMutedRef = useRef(speakerMuted);
  const micMutedRef = useRef(micMuted);
  const cameraOffRef = useRef(cameraOff);
  const onStateRef = useRef(onRemoteStateChange);
  const onRemoteJoinedRef = useRef(onRemoteJoined);

  useEffect(() => {
    localContainerRef.current = localVideoContainer;
  }, [localVideoContainer]);

  useEffect(() => {
    remoteContainerRef.current = remoteVideoContainer;
  }, [remoteVideoContainer]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    cameraOffRef.current = cameraOff;
  }, [cameraOff]);

  useEffect(() => {
    onStateRef.current = onRemoteStateChange;
  }, [onRemoteStateChange]);

  useEffect(() => {
    onRemoteJoinedRef.current = onRemoteJoined;
  }, [onRemoteJoined]);

  const [joined, setJoined] = useState(false);
  const [remoteJoined, setRemoteJoined] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [localHasVideo, setLocalHasVideo] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState("Connecting to Agora…");

  useEffect(() => {
    onStateRef.current({
      remoteJoined,
      remoteHasVideo,
      localHasVideo,
      connectionLabel,
    });
  }, [connectionLabel, localHasVideo, remoteHasVideo, remoteJoined]);

  // 1. Join Agora channel & publish initial tracks (client-only dynamic import)
  useEffect(() => {
    let cancelled = false;

    async function connect() {
      try {
        const { default: AgoraRTC } = await import("agora-rtc-sdk-ng");
        AgoraRTC.setLogLevel(3);

        if (cancelled) return;
        const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
        clientRef.current = client;

        client.on("user-joined", (user) => {
          remoteUserRef.current = user;
          setRemoteJoined(true);
          setConnectionLabel("Connected · Agora HD");
          onRemoteJoinedRef.current?.();
        });

        client.on("user-published", async (user, mediaType) => {
          await client.subscribe(user, mediaType);
          remoteUserRef.current = user;
          setRemoteJoined(true);
          setConnectionLabel("Connected · Agora HD");
          onRemoteJoinedRef.current?.();

          if (mediaType === "video") {
            setRemoteHasVideo(true);
            if (remoteContainerRef.current && user.videoTrack) {
              user.videoTrack.play(remoteContainerRef.current);
            }
          }
          if (mediaType === "audio" && user.audioTrack) {
            user.audioTrack.setVolume(speakerMutedRef.current ? 0 : 100);
            user.audioTrack.play();
          }
        });

        client.on("user-unpublished", (user, mediaType) => {
          if (mediaType === "video") {
            setRemoteHasVideo(false);
          }
          if (mediaType === "audio") {
            user.audioTrack?.stop();
          }
        });

        client.on("user-left", () => {
          remoteUserRef.current = null;
          setRemoteJoined(false);
          setRemoteHasVideo(false);
          setConnectionLabel("Peer left channel");
        });

        await client.join(appId, channelName, token, uid);
        if (cancelled) {
          await client.leave();
          return;
        }
        setJoined(true);
        setConnectionLabel("Agora channel ready");

        // Subscribe to any remote peer already publishing in the channel
        for (const existing of client.remoteUsers) {
          remoteUserRef.current = existing;
          setRemoteJoined(true);
          setConnectionLabel("Connected · Agora HD");
          onRemoteJoinedRef.current?.();
          if (existing.hasAudio) {
            await client.subscribe(existing, "audio");
            existing.audioTrack?.setVolume(speakerMutedRef.current ? 0 : 100);
            existing.audioTrack?.play();
          }
          if (existing.hasVideo) {
            await client.subscribe(existing, "video");
            setRemoteHasVideo(true);
            if (remoteContainerRef.current && existing.videoTrack) {
              existing.videoTrack.play(remoteContainerRef.current);
            }
          }
        }

        const tracksToPublish: Array<IMicrophoneAudioTrack | ICameraVideoTrack> =
          [];

        try {
          const micTrack = await AgoraRTC.createMicrophoneAudioTrack();
          if (cancelled) {
            micTrack.close();
            return;
          }
          await micTrack.setEnabled(!micMutedRef.current);
          localAudioRef.current = micTrack;
          tracksToPublish.push(micTrack);
        } catch (err) {
          console.warn("[Agora mic unavailable]", err);
          if (!cancelled) {
            toast.warning(
              "Microphone permission was denied — you can still hear the call."
            );
          }
        }

        if (callType === "VIDEO" && !cameraOffRef.current) {
          try {
            const camTrack = await AgoraRTC.createCameraVideoTrack();
            if (cancelled) {
              camTrack.close();
              return;
            }
            localVideoRef.current = camTrack;
            setLocalHasVideo(true);
            if (localContainerRef.current) {
              camTrack.play(localContainerRef.current);
            }
            tracksToPublish.push(camTrack);
          } catch (err) {
            console.warn("[Agora camera unavailable]", err);
            if (!cancelled) {
              toast.warning(
                "Camera unavailable or permission denied — continuing with audio."
              );
            }
          }
        }

        if (tracksToPublish.length > 0 && !cancelled) {
          await client.publish(tracksToPublish);
        }
      } catch (err) {
        console.error("[Agora connect error]", err);
        if (!cancelled) {
          const msg =
            err instanceof Error ? err.message : "Could not connect to Agora.";
          setConnectionLabel("Agora connection failed");
          toast.error(`Call connection failed: ${msg}`);
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      localAudioRef.current?.stop();
      localAudioRef.current?.close();
      localAudioRef.current = null;
      localVideoRef.current?.stop();
      localVideoRef.current?.close();
      localVideoRef.current = null;
      remoteUserRef.current = null;
      const client = clientRef.current;
      clientRef.current = null;
      if (client) {
        void client.leave().catch(() => undefined);
      }
    };
  }, [appId, callType, channelName, token, uid]);

  // 2. Attach local/remote video tracks whenever containers mount/remount (e.g. un-minimize PiP)
  useEffect(() => {
    if (localVideoContainer && localVideoRef.current && !cameraOff) {
      localVideoRef.current.play(localVideoContainer);
    }
  }, [cameraOff, localHasVideo, localVideoContainer]);

  useEffect(() => {
    if (
      remoteVideoContainer &&
      remoteUserRef.current?.videoTrack &&
      remoteHasVideo
    ) {
      remoteUserRef.current.videoTrack.play(remoteVideoContainer);
    }
  }, [remoteHasVideo, remoteVideoContainer]);

  // 3. React to live Mic mute toggle
  useEffect(() => {
    if (localAudioRef.current) {
      void localAudioRef.current.setEnabled(!micMuted).catch(() => undefined);
    }
  }, [micMuted]);

  // 4. React to live Camera toggle (including turning camera on mid-call)
  useEffect(() => {
    if (!joined || callType !== "VIDEO") return;
    let cancelled = false;

    async function syncCamera() {
      if (localVideoRef.current) {
        await localVideoRef.current.setEnabled(!cameraOff).catch(() => undefined);
        setLocalHasVideo(!cameraOff);
        return;
      }
      if (!cameraOff && clientRef.current) {
        try {
          const { default: AgoraRTC } = await import("agora-rtc-sdk-ng");
          const camTrack = await AgoraRTC.createCameraVideoTrack();
          if (cancelled) {
            camTrack.close();
            return;
          }
          localVideoRef.current = camTrack;
          setLocalHasVideo(true);
          if (localContainerRef.current) camTrack.play(localContainerRef.current);
          await clientRef.current.publish([camTrack]);
        } catch (err) {
          console.warn("[Agora camera toggle failed]", err);
          if (!cancelled) {
            toast.warning("Could not turn on camera — check browser permissions.");
          }
        }
      }
    }

    void syncCamera();
    return () => {
      cancelled = true;
    };
  }, [callType, cameraOff, joined]);

  // 5. React to live Speaker mute toggle
  useEffect(() => {
    if (remoteUserRef.current?.audioTrack) {
      remoteUserRef.current.audioTrack.setVolume(speakerMuted ? 0 : 100);
    }
  }, [speakerMuted]);

  return null;
}
