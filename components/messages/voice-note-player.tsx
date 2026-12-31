"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

interface VoiceNotePlayerProps {
  audioUrl?: string | null;
  durationSec: number;
  waveform: number[];
  isOwn: boolean;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VoiceNotePlayer({
  audioUrl,
  durationSec,
  waveform,
  isOwn,
}: VoiceNotePlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const progressRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const bars = waveform.length ? waveform : [30, 55, 72, 48, 88, 64, 42, 76, 58, 38, 66, 82, 50, 34, 60, 74, 46, 30];

  useEffect(() => {
    if (!playing) return;

    if (audioUrl && audioRef.current) {
      const el = audioRef.current;
      el.playbackRate = speed;
      el.play().catch(() => setPlaying(false));
      const onTimeUpdate = () => {
        if (el.duration && Number.isFinite(el.duration)) {
          const next = Math.min(1, el.currentTime / el.duration);
          progressRef.current = next;
          setProgress(next);
        }
      };
      const onEnded = () => {
        progressRef.current = 0;
        setPlaying(false);
        setProgress(0);
      };
      el.addEventListener("timeupdate", onTimeUpdate);
      el.addEventListener("ended", onEnded);
      return () => {
        el.pause();
        el.removeEventListener("timeupdate", onTimeUpdate);
        el.removeEventListener("ended", onEnded);
      };
    }

    // Smooth simulated playback for sample voice notes without external audio
    const stepMs = 100;
    const totalMs = Math.max(1000, durationSec * 1000);
    const interval = setInterval(() => {
      const next = progressRef.current + (stepMs * speed) / totalMs;
      if (next >= 1) {
        progressRef.current = 0;
        clearInterval(interval);
        setPlaying(false);
        setProgress(0);
        return;
      }
      progressRef.current = next;
      setProgress(next);
    }, stepMs);

    return () => clearInterval(interval);
  }, [audioUrl, durationSec, playing, speed]);

  const togglePlay = () => {
    if (playing) {
      audioRef.current?.pause();
      setPlaying(false);
    } else {
      if (progressRef.current >= 0.99) {
        progressRef.current = 0;
        setProgress(0);
      }
      setPlaying(true);
    }
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const handleSeek = (barIndex: number) => {
    const ratio = (barIndex + 0.5) / bars.length;
    progressRef.current = ratio;
    setProgress(ratio);
    if (audioRef.current && audioRef.current.duration) {
      audioRef.current.currentTime = ratio * audioRef.current.duration;
    }
  };

  const currentSec = playing ? Math.round(progress * durationSec) : durationSec;

  return (
    <div className="flex min-w-[220px] max-w-[280px] items-center gap-2.5 py-0.5">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95",
          isOwn
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        )}
      >
        {playing ? (
          <Pause className="size-4 fill-current" />
        ) : (
          <Play className="ml-0.5 size-4 fill-current" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          className="flex h-7 items-center gap-[2.5px]"
          role="group"
          aria-label="Voice note waveform"
        >
          {bars.map((height, pos) => {
            const barRatio = pos / bars.length;
            const filled = barRatio <= progress;
            return (
              <button
                key={`wave-${pos}-${height}`}
                type="button"
                onClick={() => handleSeek(pos)}
                aria-label={`Jump to ${Math.round(barRatio * 100)}%`}
                style={{ height: `${Math.max(18, Math.min(100, height))}%` }}
                className={cn(
                  "flex-1 rounded-full transition-colors",
                  isOwn
                    ? filled
                      ? "bg-white"
                      : "bg-white/35 hover:bg-white/60"
                    : filled
                    ? "bg-primary"
                    : "bg-foreground/20 hover:bg-foreground/35"
                )}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] font-medium tabular-nums">
          <span className={isOwn ? "text-white/80" : "text-muted-foreground"}>
            {formatDuration(currentSec)}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold transition-colors",
              isOwn
                ? "bg-white/15 text-white hover:bg-white/25"
                : "bg-foreground/10 text-foreground hover:bg-foreground/15"
            )}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}
