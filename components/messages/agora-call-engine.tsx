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
  const cameraBusyRef = useRef(false);
  const unmountedRef = useRef(false);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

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
  const [cameraSyncTick, setCameraSyncTick] = useState(0);
  const [remoteJoined, setRemoteJoined] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [localHasVideo, setLocalHasVideo] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState("Connecting…");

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
          setConnectionLabel("Connected");
          onRemoteJoinedRef.current?.();
        });

        client.on("user-published", async (user, mediaType) => {
          await client.subscribe(user, mediaType);
          if (cancelled) return;
          remoteUserRef.current = user;
          setRemoteJoined(true);
          setConnectionLabel("Connected");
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
          setConnectionLabel("Peer left");
        });

        await client.join(appId, channelName, token, uid);
        if (cancelled) {
          await client.leave();
          return;
        }
        setConnectionLabel("Connected");

        // Subscribe to any remote peer already publishing in the channel
        await Promise.all(
          client.remoteUsers.map(async (existing) => {
            if (cancelled) return;
            remoteUserRef.current = existing;
            setRemoteJoined(true);
            setConnectionLabel("Connected");
            onRemoteJoinedRef.current?.();
            if (existing.hasAudio) {
              await client.subscribe(existing, "audio");
              if (cancelled) return;
              existing.audioTrack?.setVolume(speakerMutedRef.current ? 0 : 100);
              existing.audioTrack?.play();
            }
            if (existing.hasVideo) {
              await client.subscribe(existing, "video");
              if (cancelled) return;
              setRemoteHasVideo(true);
              if (remoteContainerRef.current && existing.videoTrack) {
                existing.videoTrack.play(remoteContainerRef.current);
              }
            }
          })
        );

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
          console.warn("[Call mic unavailable]", err);
          if (!cancelled) {
            toast.warning(
              "Microphone permission was denied — you can still hear the call."
            );
          }
        }

        if (callType === "VIDEO" && !cameraOffRef.current) {
          cameraBusyRef.current = true;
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
            console.warn("[Call camera unavailable]", err);
            if (!cancelled) {
              toast.warning(
                "Camera unavailable or permission denied — continuing with audio."
              );
            }
          } finally {
            cameraBusyRef.current = false;
          }
        }

        if (tracksToPublish.length > 0 && !cancelled) {
          await client.publish(tracksToPublish);
        }

        // Only mark joined after initial tracks are created & published so
        // the camera-toggle effect never races to publish a duplicate video track.
        if (!cancelled) {
          setJoined(true);
        }
      } catch (err) {
        console.error("[Call connect error]", err);
        if (!cancelled) {
          setConnectionLabel("Connection interrupted");
          toast.error("Couldn't connect call. Please check permissions and try again.");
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
        if (cancelled) return;
        setLocalHasVideo(!cameraOff);
        return;
      }
      if (!cameraOff && clientRef.current && !cameraBusyRef.current) {
        const alreadyPublishedVideo = clientRef.current.localTracks.some(
          (t) => t.trackMediaType === "video"
        );
        if (alreadyPublishedVideo) return;

        cameraBusyRef.current = true;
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
          console.warn("[Call camera toggle failed]", err);
          if (!cancelled) {
            toast.warning("Could not turn on camera — check browser permissions.");
          }
        } finally {
          cameraBusyRef.current = false;
          if (
            cancelled &&
            !unmountedRef.current &&
            !cameraOffRef.current &&
            !localVideoRef.current
          ) {
            setCameraSyncTick((n) => n + 1);
          }
        }
      }
    }

    void syncCamera();
    return () => {
      cancelled = true;
    };
  }, [callType, cameraOff, cameraSyncTick, joined]);

  // 5. React to live Speaker mute toggle
  useEffect(() => {
    if (remoteUserRef.current?.audioTrack) {
      remoteUserRef.current.audioTrack.setVolume(speakerMuted ? 0 : 100);
    }
  }, [speakerMuted]);

  return null;
}
