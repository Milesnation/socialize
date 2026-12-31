"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Crop,
  Loader2,
  Move,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface CropAspectPreset {
  id: string;
  label: string;
  /** Width / Height ratio. Omit or null for "Original" image aspect ratio. */
  ratio: number | null;
}

export const POST_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "original", label: "Original", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

export const STORY_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "9:16", label: "9:16 Story", ratio: 9 / 16 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "1:1", label: "1:1", ratio: 1 },
];

export const AVATAR_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "1:1", label: "1:1", ratio: 1 },
];

export const BANNER_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "3:1", label: "3:1 Cover", ratio: 3 },
];

interface ImageCropDialogProps {
  file: File | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  presets?: CropAspectPreset[];
  defaultPresetId?: string;
  circularMask?: boolean;
  maxOutputPx?: number;
  queueBadge?: string;
  onConfirm: (croppedFile: File) => void | Promise<void>;
}

const STAGE_MAX_W = 320;
const STAGE_MAX_H = 320;

function computeFrameSize(aspectRatio: number): { width: number; height: number } {
  const safeRatio = Math.max(0.4, Math.min(3.5, aspectRatio));
  let width = STAGE_MAX_W;
  let height = width / safeRatio;
  if (height > STAGE_MAX_H) {
    height = STAGE_MAX_H;
    width = height * safeRatio;
  }
  return {
    width: Math.round(width),
    height: Math.round(height),
  };
}

function ImageCropEditor({
  file,
  onClose,
  title,
  description,
  confirmLabel,
  presets,
  defaultPresetId,
  circularMask,
  maxOutputPx,
  queueBadge,
  onConfirm,
}: {
  file: File;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  presets: CropAspectPreset[];
  defaultPresetId?: string;
  circularMask: boolean;
  maxOutputPx: number;
  queueBadge?: string;
  onConfirm: (croppedFile: File) => void | Promise<void>;
}) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);
  const [presetId, setPresetId] = useState<string>(
    defaultPresetId ?? presets[0]?.id ?? "original"
  );
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (cancelled) return;
      if (typeof reader.result === "string") {
        setImageSrc(reader.result);
        setLoadError(null);
      } else {
        setLoadError("Could not read this image file.");
      }
    };
    reader.onerror = () => {
      if (!cancelled) {
        setLoadError("Could not read this image. Try a JPG, PNG, or WebP file.");
      }
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
      if (reader.readyState === FileReader.LOADING) {
        reader.abort();
      }
    };
  }, [file]);
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const effectiveNat = useMemo(() => {
    if (!natSize) return null;
    const swapped = rotation % 180 !== 0;
    return {
      w: swapped ? natSize.h : natSize.w,
      h: swapped ? natSize.w : natSize.h,
    };
  }, [natSize, rotation]);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === presetId) ?? presets[0],
    [presetId, presets]
  );

  const targetAspect = useMemo(() => {
    if (activePreset?.ratio) return activePreset.ratio;
    if (effectiveNat) return effectiveNat.w / effectiveNat.h;
    return 1;
  }, [activePreset, effectiveNat]);

  const frame = useMemo(() => computeFrameSize(targetAspect), [targetAspect]);

  const baseScale = useMemo(() => {
    if (!effectiveNat) return 1;
    return Math.max(frame.width / effectiveNat.w, frame.height / effectiveNat.h);
  }, [effectiveNat, frame.height, frame.width]);

  const clampOffset = useCallback(
    (x: number, y: number, nextZoom = zoom) => {
      if (!effectiveNat) return { x: 0, y: 0 };
      const dispW = effectiveNat.w * baseScale * nextZoom;
      const dispH = effectiveNat.h * baseScale * nextZoom;
      const maxX = Math.max(0, (dispW - frame.width) / 2);
      const maxY = Math.max(0, (dispH - frame.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    [baseScale, effectiveNat, frame.height, frame.width, zoom]
  );

  const clampedOffset = useMemo(
    () => clampOffset(offset.x, offset.y, zoom),
    [clampOffset, offset.x, offset.y, zoom]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!effectiveNat) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: clampedOffset.x,
      origY: clampedOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(clampOffset(drag.origX + dx, drag.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    dragStartRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((prev) => {
      const next = Math.max(1, Math.min(3, Number((prev + delta).toFixed(2))));
      setOffset((o) => clampOffset(o.x, o.y, next));
      return next;
    });
  };

  const handleZoomChange = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(3, nextZoom));
    setZoom(clamped);
    setOffset((o) => clampOffset(o.x, o.y, clamped));
  };

  const handleRotate = () => {
    setRotation((r) => (r + 90) % 360);
    setOffset({ x: 0, y: 0 });
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirm = async () => {
    if (!file || !imgRef.current || !natSize || !effectiveNat) return;
    setExporting(true);
    try {
      const img = imgRef.current;
      const scale = baseScale * zoom;
      const naturalVisibleW = frame.width / scale;
      const naturalVisibleH = frame.height / scale;

      const longest = Math.max(naturalVisibleW, naturalVisibleH);
      const downscale = longest > maxOutputPx ? maxOutputPx / longest : 1;
      const outW = Math.max(1, Math.round(naturalVisibleW * downscale));
      const outH = Math.max(1, Math.round(naturalVisibleH * downscale));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, outW, outH);

      const ratio = outW / frame.width;
      ctx.save();
      ctx.translate(
        outW / 2 + clampedOffset.x * ratio,
        outH / 2 + clampedOffset.y * ratio
      );
      ctx.rotate((rotation * Math.PI) / 180);
      const drawW = natSize.w * scale * ratio;
      const drawH = natSize.h * scale * ratio;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Prefer compact WebP (typically 5-10x smaller than PNG) with JPEG fallback
      let blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.82)
      );
      let mime = "image/webp";
      let ext = "webp";

      if (!blob || blob.type !== "image/webp") {
        blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.84)
        );
        mime = "image/jpeg";
        ext = "jpg";
      }

      if (!blob) throw new Error("Failed to render cropped image.");

      const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
      const croppedFile = new File([blob], `${baseName}-cropped.${ext}`, {
        type: mime,
        lastModified: Date.now(),
      });

      await onConfirm(croppedFile);
    } catch (err) {
      console.error("[ImageCropDialog export]", err);
    } finally {
      setExporting(false);
    }
  };

  const renderedW = natSize ? natSize.w * baseScale * zoom : undefined;
  const renderedH = natSize ? natSize.h * baseScale * zoom : undefined;

  return (
    <>
      <DialogHeader>
        <div className="flex items-center justify-between gap-2 pr-6">
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Crop className="size-4 text-primary" />
            <span>{title}</span>
          </DialogTitle>
          {queueBadge && (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
              {queueBadge}
            </span>
          )}
        </div>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>

        {/* Aspect Ratio Selector */}
        {presets.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setPresetId(preset.id);
                  setOffset({ x: 0, y: 0 });
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  activePreset?.id === preset.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        {/* Interactive Crop Stage */}
        <div className="flex items-center justify-center rounded-2xl bg-zinc-950/95 p-4 select-none">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: frame.width, height: frame.height }}
            className={cn(
              "relative overflow-hidden border border-white/25 bg-black touch-none",
              circularMask ? "rounded-full" : "rounded-xl",
              dragging ? "cursor-grabbing" : "cursor-grab"
            )}
          >
            {imageSrc && !loadError && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                    setNatSize({
                      w: el.naturalWidth,
                      h: el.naturalHeight,
                    });
                  }
                }}
                onError={() => {
                  setLoadError(
                    "This image format isn't supported in your browser. Try JPG, PNG, or WebP."
                  );
                }}
                style={
                  renderedW && renderedH
                    ? {
                        width: `${renderedW}px`,
                        height: `${renderedH}px`,
                        maxWidth: "none",
                        maxHeight: "none",
                        transform: `translate(-50%, -50%) translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${rotation}deg)`,
                      }
                    : { opacity: 0 }
                }
                className="pointer-events-none absolute top-1/2 left-1/2 select-none"
              />
            )}

            {!natSize && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="size-6 animate-spin text-white/75" />
              </div>
            )}

            {loadError && (
              <div className="absolute inset-0 flex items-center justify-center px-4 text-center">
                <p className="text-xs font-medium text-rose-300">{loadError}</p>
              </div>
            )}

            {/* Rule-of-thirds overlay grid */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-150",
                dragging ? "opacity-80" : "opacity-35"
              )}
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
            </div>

            {/* Subtle drag hint pill */}
            {natSize && !dragging && (
              <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                <Move className="size-3" />
                Drag to adjust
              </div>
            )}
          </div>
        </div>

        {/* Zoom & Rotate Controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            aria-label="Zoom out"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/80"
          >
            <ZoomOut className="size-4" />
          </button>

          <input
            type="range"
            min={1}
            max={3}
            step={0.02}
            value={zoom}
            onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
            aria-label="Zoom level"
            className="h-1.5 flex-1 cursor-pointer accent-primary"
          />

          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            aria-label="Zoom in"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/80"
          >
            <ZoomIn className="size-4" />
          </button>

          <span className="w-10 text-right font-mono text-xs text-muted-foreground tabular-nums">
            {zoom.toFixed(1)}x
          </span>

          <button
            type="button"
            onClick={handleRotate}
            aria-label="Rotate 90 degrees"
            title="Rotate 90°"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/80"
          >
            <RotateCw className="size-4" />
          </button>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="rounded-xl text-xs text-muted-foreground"
          >
            Reset
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={exporting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={exporting || !natSize}
              className="rounded-xl font-semibold"
            >
              {exporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" />
              )}
              <span>{confirmLabel}</span>
            </Button>
          </div>
        </DialogFooter>
    </>
  );
}

export function ImageCropDialog({
  file,
  open,
  onOpenChange,
  title = "Resize & Frame Photo",
  description = "Drag to reposition and zoom to choose the exact part of the image to show.",
  confirmLabel = "Use Photo",
  presets = POST_ASPECT_PRESETS,
  defaultPresetId,
  circularMask = false,
  maxOutputPx = 1200,
  queueBadge,
  onConfirm,
}: ImageCropDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl p-5">
        {open && file && (
          <ImageCropEditor
            key={`${file.name}-${file.size}-${file.lastModified}-${defaultPresetId ?? ""}`}
            file={file}
            onClose={() => onOpenChange(false)}
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            presets={presets}
            defaultPresetId={defaultPresetId}
            circularMask={circularMask}
            maxOutputPx={maxOutputPx}
            queueBadge={queueBadge}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
