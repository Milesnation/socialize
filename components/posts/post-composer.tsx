"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { POST_ASPECT_PRESETS } from "@/lib/crop-presets";
import { useSocialStore } from "@/components/providers/social-store";
import { SAMPLE_UPLOAD_LIBRARY } from "@/lib/constants";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import { cn } from "@/lib/utils";

const ImageCropDialog = dynamic(
  () =>
    import("@/components/ui/image-crop-dialog").then((m) => m.ImageCropDialog),
  { ssr: false }
);

interface DraftImage {
  id: string;
  url: string;
  fileKey: string;
  alt: string;
}

interface PostComposerProps {
  variant?: "inline" | "dialog";
  onSuccess?: () => void;
}

export function PostComposer({
  variant = "inline",
  onSuccess,
}: PostComposerProps) {
  const { currentUser, isAuthenticated, createPost, requireAuth } =
    useSocialStore();
  const [content, setContent] = useState("");
  const [images, setImages] = useState<DraftImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSamplePicker, setShowSamplePicker] = useState(false);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [cropBatchTotal, setCropBatchTotal] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isAuthenticated || !currentUser) return null;

  const charCount = content.length;
  const canPublish =
    !uploading &&
    !submitting &&
    charCount <= 500 &&
    (content.trim().length > 0 || images.length > 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    const slotsLeft = 4 - images.length;
    if (slotsLeft <= 0) {
      toast.error("Maximum 4 images per post.");
      return;
    }
    if (files.length > slotsLeft) {
      toast.error(`Only ${slotsLeft} more image(s) can be added.`);
    }
    const accepted = files.slice(0, slotsLeft).filter((file) => {
      if (file.size > 20 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 20 MB.`);
        return false;
      }
      return true;
    });
    if (!accepted.length) return;

    setCropQueue(accepted);
    setCropBatchTotal(accepted.length);
  };

  const handleCropConfirm = async (croppedFile: File) => {
    const remaining = cropQueue.slice(1);
    setCropQueue(remaining);
    if (remaining.length === 0) setCropBatchTotal(0);

    setUploading(true);
    try {
      const res = await uploadFileToNeonStorage(croppedFile, "posts");
      setImages((prev) => [
        ...prev,
        {
          id: `img_${res.key}`,
          url: res.url,
          fileKey: res.key,
          alt: croppedFile.name,
        },
      ]);
      toast.success("Photo attached.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleAddSample = (sample: (typeof SAMPLE_UPLOAD_LIBRARY)[number]) => {
    if (images.length >= 4) {
      toast.error("Maximum 4 images per post.");
      return;
    }
    setImages((prev) => [
      ...prev,
      {
        id: `sample_${Date.now()}_${Math.random()}`,
        url: sample.url,
        fileKey: `seed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        alt: sample.alt,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuth("create a post")) return;
    setSubmitting(true);
    try {
      const created = await createPost({
        content,
        images: images.map(({ url, fileKey, alt }) => ({ url, fileKey, alt })),
      });
      if (created) {
        setContent("");
        setImages([]);
        setShowSamplePicker(false);
        onSuccess?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        variant === "inline" && "surface-card p-4 sm:p-5",
        variant === "dialog" && "flex flex-col gap-3"
      )}
    >
      <div className="flex items-start gap-3">
        <UserAvatar
          src={currentUser.avatarUrl}
          name={currentUser.name}
          size="md"
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1">
          <textarea
            id={variant === "dialog" ? "post-composer-dialog" : "post-composer-inline"}
            name="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="What's on your mind?"
            rows={variant === "dialog" ? 4 : content.length > 80 ? 3 : 2}
            maxLength={520}
            className="w-full resize-none rounded-2xl border border-transparent bg-muted/65 px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary/35 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>

        {variant === "inline" && (
          <Button
            type="submit"
            disabled={!canPublish}
            className="hidden h-10 shrink-0 rounded-full px-5 font-semibold shadow-sm shadow-primary/20 sm:inline-flex"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              "Share Post"
            )}
          </Button>
        )}
      </div>

      {images.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:pl-13">
          {images.map((img, idx) => (
            <div
              key={img.id}
              className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.alt}
                className="size-full object-cover"
              />
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {idx + 1}
              </span>
              <button
                type="button"
                onClick={() =>
                  setImages((prev) => prev.filter((item) => item.id !== img.id))
                }
                aria-label="Remove attachment"
                className="absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {showSamplePicker && (
        <div className={cn("mt-3", variant === "inline" && "sm:pl-13")}>
          <div className="rounded-xl border border-border/80 bg-muted/45 p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Quick-attach sample photos (up to 4)
              </span>
              <button
                type="button"
                onClick={() => setShowSamplePicker(false)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {SAMPLE_UPLOAD_LIBRARY.map((sample) => (
                <button
                  key={sample.url}
                  type="button"
                  onClick={() => handleAddSample(sample)}
                  className="group relative aspect-square overflow-hidden rounded-lg border-2 border-transparent transition-colors hover:border-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sample.url}
                    alt={sample.alt}
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div
        className={cn(
          "mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3",
          variant === "inline" && "sm:pl-13"
        )}
      >
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={images.length >= 4 || uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-45"
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin text-primary" />
            ) : (
              <ImagePlus className="size-4 text-primary" />
            )}
            <span>
              {uploading
                ? "Uploading..."
                : `Photos ${images.length > 0 ? `(${images.length}/4)` : ""}`}
            </span>
          </button>

          <button
            type="button"
            disabled={images.length >= 4 || uploading}
            onClick={() => setShowSamplePicker((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-45"
          >
            <Sparkles className="size-3.5 text-sky-500" />
            <span>Gallery</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={cn(
              "text-xs tabular-nums",
              charCount > 500
                ? "font-semibold text-destructive"
                : charCount > 450
                ? "font-medium text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
            )}
          >
            {charCount}/500
          </span>

          <Button
            type="submit"
            disabled={!canPublish}
            size="sm"
            className={cn(
              "h-9 rounded-full px-5 font-semibold shadow-sm shadow-primary/20",
              variant === "inline" && "sm:hidden"
            )}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              "Share Post"
            )}
          </Button>
        </div>
      </div>

      {cropQueue.length > 0 && (
        <ImageCropDialog
          file={cropQueue[0] ?? null}
          open={cropQueue.length > 0}
          onOpenChange={(next) => {
            if (!next) {
              setCropQueue([]);
              setCropBatchTotal(0);
            }
          }}
          title="Resize & Frame Photo"
          description="Zoom and drag to choose the exact part of the photo visible in your post."
          confirmLabel={cropQueue.length > 1 ? "Attach & Next" : "Attach Photo"}
          presets={POST_ASPECT_PRESETS}
          defaultPresetId="original"
          queueBadge={
            cropBatchTotal > 1
              ? `Photo ${cropBatchTotal - cropQueue.length + 1} of ${cropBatchTotal}`
              : undefined
          }
          onConfirm={handleCropConfirm}
        />
      )}
    </form>
  );
}

export function PostComposerDialog() {
  const { composerOpen, setComposerOpen } = useSocialStore();

  return (
    <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
      <DialogContent className="sm:max-w-[540px] rounded-2xl p-5">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">Create Post</DialogTitle>
          <DialogDescription>
            Share an update with up to 500 characters and up to 4 images stored in Neon Object Storage. You&apos;ll have 1 hour to edit after publishing.
          </DialogDescription>
        </DialogHeader>
        <PostComposer
          variant="dialog"
          onSuccess={() => setComposerOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
