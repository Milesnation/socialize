"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadFileToNeonStorage } from "@/lib/upload-client";

interface VoiceNoteRecorderProps {
  onSend: (
    durationSec: number,
    waveform: number[],
    audioUrl: string | null,
    audioKey: string | null
  ) => void;
  onRecordingChange?: (recording: boolean) => void;
  disabled?: boolean;
}

export function VoiceNoteRecorder({
  onSend,
  onRecordingChange,
  disabled,
}: VoiceNoteRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bars, setBars] = useState<number[]>([25, 42, 60, 48, 72, 36, 54, 68]);
  const [usingDemoMic, setUsingDemoMic] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const waveformHistoryRef = useRef<number[]>([]);
  const elapsedRef = useRef(0);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);
    }, 1000);

    const waveTimer = setInterval(() => {
      const sample = Math.floor(24 + Math.random() * 72);
      waveformHistoryRef.current.push(sample);
      setBars((prev) => [...prev.slice(-17), sample]);
    }, 180);

    return () => {
      clearInterval(timer);
      clearInterval(waveTimer);
    };
  }, [recording]);

  useEffect(() => {
    return () => stopTracks();
  }, []);

  const startRecording = async () => {
    elapsedRef.current = 0;
    setElapsedSec(0);
    waveformHistoryRef.current = [];
    chunksRef.current = [];
    setUsingDemoMic(false);

    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setRecording(true);
        onRecordingChange?.(true);
        return;
      } catch {
        // Fallback when mic permission is unavailable
      }
    }

    setUsingDemoMic(true);
    setRecording(true);
    onRecordingChange?.(true);
  };

  const cancelRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    stopTracks();
    setRecording(false);
    onRecordingChange?.(false);
    setElapsedSec(0);
  };

  const finishAndSend = () => {
    const duration = Math.max(1, elapsedRef.current);
    const collected =
      waveformHistoryRef.current.length >= 12
        ? waveformHistoryRef.current.slice(-24)
        : [
            32, 48, 72, 64, 88, 52, 76, 90, 62, 44, 68, 84, 58, 40, 74, 60, 46,
            30,
          ];

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stopTracks();
        if (blob.size > 0) {
          setUploading(true);
          try {
            const uploaded = await uploadFileToNeonStorage(
              blob,
              "voice",
              `voice-${Date.now()}.webm`
            );
            onSend(duration, collected, uploaded.url, uploaded.key);
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Voice upload failed."
            );
          } finally {
            setUploading(false);
          }
        } else {
          onSend(duration, collected, null, null);
        }
      };
      recorder.stop();
    } else {
      stopTracks();
      onSend(duration, collected, null, null);
    }

    setRecording(false);
    onRecordingChange?.(false);
    setElapsedSec(0);
  };

  const formattedTime = `${Math.floor(elapsedSec / 60)}:${(elapsedSec % 60)
    .toString()
    .padStart(2, "0")}`;

  if (!recording) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled || uploading}
        onClick={startRecording}
        aria-label="Record voice note"
        title="Record voice note"
        className="size-9 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-primary"
      >
        {uploading ? (
          <Loader2 className="size-[18px] animate-spin text-primary" />
        ) : (
          <Mic className="size-[18px]" />
        )}
      </Button>
    );
  }

  return (
    <div className="flex flex-1 items-center gap-2.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1.5">
      <button
        type="button"
        onClick={cancelRecording}
        aria-label="Cancel voice note"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-destructive transition-colors hover:bg-destructive/15"
      >
        <Trash2 className="size-4" />
      </button>

      <div className="flex items-center gap-2">
        <span className="size-2.5 animate-pulse rounded-full bg-rose-500" />
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {formattedTime}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="flex h-6 flex-1 items-center gap-[3px] overflow-hidden px-1"
      >
        {bars.map((val, idx) => (
          <span
            key={idx}
            style={{
              transform: `scaleY(${Math.max(0.2, Math.min(1, val / 100))})`,
            }}
            className="h-full w-1 flex-1 origin-center rounded-full bg-rose-500/80 transition-transform duration-150 will-change-transform motion-reduce:transition-none"
          />
        ))}
      </div>

      {usingDemoMic && (
        <span className="hidden text-[10px] font-medium text-muted-foreground sm:inline">
          Preview
        </span>
      )}

      <Button
        type="button"
        size="icon-sm"
        onClick={finishAndSend}
        aria-label="Send voice note"
        className="size-8 shrink-0 rounded-full shadow-xs"
      >
        <Send className="size-3.5" />
      </Button>
    </div>
  );
}
