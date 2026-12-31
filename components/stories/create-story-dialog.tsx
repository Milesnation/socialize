"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Clock, Crop, ImagePlus, Loader2, Sparkles, Type, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { STORY_ASPECT_PRESETS } from "@/lib/crop-presets";
import {
  STORY_GRADIENTS,
  getStoryGradientClass,
} from "@/components/stories/story-gradients";
import { useSocialStore } from "@/components/providers/social-store";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import { cn } from "@/lib/utils";

const ImageCropDialog = dynamic(
  () =>
    import("@/components/ui/image-crop-dialog").then((m) => m.ImageCropDialog),
  { ssr: false }
);

interface CreateStoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateStoryDialog({
  open,
  onOpenChange,
}: CreateStoryDialogProps) {
  const { createStory } = useSocialStore();
  const [mode, setMode] = useState<"photo" | "text">("photo");
  const [caption, setCaption] = useState("");
  const [gradient, setGradient] = useState("ocean");
  const [media, setMedia] = useState<{ url: string; key: string } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setCaption("");
    setMedia(null);
    setPendingFile(null);
    setGradient("ocean");
    setMode("photo");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Please pick an image smaller than 20 MB.");
      return;
    }
    setPendingFile(file);
  };

  const handleCropConfirm = async (croppedFile: File) => {
    setPendingFile(null);
    setUploading(true);
    try {
      const uploaded = await uploadFileToNeonStorage(croppedFile, "stories");
      setMedia(uploaded);
      setMode("photo");
      toast.success("Story photo ready.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const canPublish =
    !uploading &&
    !publishing &&
    (mode === "photo" ? Boolean(media) : caption.trim().length > 0);

  const handlePublish = async () => {
    if (!canPublish) return;
    setPublishing(true);
    try {
      const created = await createStory({
        mediaUrl: mode === "photo" ? media?.url ?? null : null,
        mediaKey: mode === "photo" ? media?.key ?? null : null,
        caption: caption.trim() || null,
        bgGradient: mode === "text" ? gradient : null,
      });
      if (created) {
        reset();
        onOpenChange(false);
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl p-5">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle className="text-base font-bold">
                Add to Your Story
              </DialogTitle>
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                <Clock className="size-3" />
                24h
              </span>
            </div>
            <DialogDescription>
              Share a photo or text update that disappears automatically after 24 hours.
            </DialogDescription>
          </DialogHeader>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1">
            <button
              type="button"
              onClick={() => setMode("photo")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors",
                mode === "photo"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ImagePlus className="size-3.5" />
              Photo Story
            </button>
            <button
              type="button"
              onClick={() => setMode("text")}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors",
                mode === "text"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Type className="size-3.5" />
              Text Story
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFilePick}
            className="hidden"
          />

          {/* 9:16 Story Preview Canvas */}
          <div className="flex justify-center">
            {mode === "photo" ? (
              <div className="relative flex aspect-[9/16] h-[340px] w-auto flex-col items-center justify-center overflow-hidden rounded-2xl border border-border bg-zinc-950">
                {media ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={media.url}
                      alt="Story preview"
                      className="size-full object-cover"
                    />
                    {caption.trim() && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pt-8 pb-3 text-center">
                        <p className="text-xs font-medium text-white drop-shadow">
                          {caption}
                        </p>
                      </div>
                    )}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Replace & crop photo"
                        className="inline-flex size-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                      >
                        <Crop className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMedia(null)}
                        aria-label="Remove story photo"
                        className="inline-flex size-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex size-full flex-col items-center justify-center gap-2.5 px-5 text-center text-white/80 transition-colors hover:bg-white/5"
                  >
                    {uploading ? (
                      <Loader2 className="size-8 animate-spin text-primary" />
                    ) : (
                      <div className="flex size-12 items-center justify-center rounded-2xl bg-white/10 text-white">
                        <ImagePlus className="size-6" />
                      </div>
                    )}
                    <span className="text-xs font-semibold text-white">
                      {uploading ? "Uploading photo..." : "Upload & frame photo"}
                    </span>
                    <span className="text-[11px] text-white/60">
                      Drag and zoom to pick the exact visible crop
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  "relative flex aspect-[9/16] h-[340px] w-auto flex-col items-center justify-center overflow-hidden rounded-2xl p-5 text-center text-white shadow-inner",
                  getStoryGradientClass(gradient)
                )}
              >
                <p className="max-w-full break-words text-base font-bold leading-snug drop-shadow-sm">
                  {caption.trim() || "Share a quick thought..."}
                </p>
              </div>
            )}
          </div>

          {/* Gradient Picker for Text Stories */}
          {mode === "text" && (
            <div className="flex items-center justify-center gap-2">
              {STORY_GRADIENTS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGradient(g.id)}
                  aria-label={g.label}
                  title={g.label}
                  className={cn(
                    "size-7 rounded-full transition-transform",
                    g.className,
                    gradient === g.id
                      ? "scale-110 ring-2 ring-primary ring-offset-2 ring-offset-card"
                      : "opacity-80 hover:opacity-100"
                  )}
                />
              ))}
            </div>
          )}

          {/* Caption / Text Input */}
          <div>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={280}
              placeholder={
                mode === "photo"
                  ? "Add an optional caption..."
                  : "Write your story text..."
              }
              className="h-10 w-full rounded-xl border border-border bg-muted/50 px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/40 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
            <div className="mt-1 flex justify-end">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {caption.length}/280
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!canPublish}
              onClick={() => void handlePublish()}
              className="rounded-xl font-semibold"
            >
              {publishing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              Share Story
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pendingFile && (
        <ImageCropDialog
          file={pendingFile}
          open={Boolean(pendingFile)}
          onOpenChange={(next) => {
            if (!next) setPendingFile(null);
          }}
          title="Frame Story Photo"
          description="Zoom and drag to choose the exact visible part of your story."
          confirmLabel="Use for Story"
          presets={STORY_ASPECT_PRESETS}
          defaultPresetId="9:16"
          maxOutputPx={1440}
          onConfirm={handleCropConfirm}
        />
      )}
    </>
  );
}
