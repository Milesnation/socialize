"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Clock, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { POST_ASPECT_PRESETS } from "@/lib/crop-presets";
import { useSocialStore } from "@/components/providers/social-store";
import { useNow } from "@/lib/hooks/use-now";
import {
  formatRemainingEditTime,
  getRemainingEditMs,
} from "@/lib/domain/edit-window";
import { SAMPLE_UPLOAD_LIBRARY } from "@/lib/constants";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import type { PostDTO, PostImageItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const ImageCropDialog = dynamic(
  () =>
    import("@/components/ui/image-crop-dialog").then((m) => m.ImageCropDialog),
  { ssr: false }
);

interface EditPostDialogProps {
  post: PostDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditPostForm({
  post,
  onClose,
}: {
  post: PostDTO;
  onClose: () => void;
}) {
  const { updatePost } = useSocialStore();
  const nowMs = useNow(1000);
  const [content, setContent] = useState(post.content ?? "");
  const [images, setImages] = useState<PostImageItem[]>(post.images);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showSamplePicker, setShowSamplePicker] = useState(false);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [cropBatchTotal, setCropBatchTotal] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const remainingMs = getRemainingEditMs(post.createdAt, new Date(nowMs));
  const expired = remainingMs <= 0;
  const charCount = content.length;
  const canSave =
    !expired &&
    !uploading &&
    !saving &&
    charCount <= 500 &&
    (content.trim().length > 0 || images.length > 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    const slotsLeft = 4 - images.length;
    if (files.length > slotsLeft) {
      toast.error(`You can add up to ${slotsLeft} more image(s).`);
    }
    const valid = files.slice(0, slotsLeft).filter((file) => {
      if (file.size > 20 * 1024 * 1024) {
        toast.error(`${file.name} exceeds the 20 MB limit.`);
        return false;
      }
      return true;
    });
    if (!valid.length) return;

    setCropQueue(valid);
    setCropBatchTotal(valid.length);
  };

  const handleCropConfirm = async (croppedFile: File) => {
    const remaining = cropQueue.slice(1);
    setCropQueue(remaining);
    if (remaining.length === 0) setCropBatchTotal(0);

    setUploading(true);
    try {
      const uploaded = await uploadFileToNeonStorage(croppedFile, "posts");
      setImages((prev) => [
        ...prev,
        {
          id: `img_edit_${uploaded.key}`,
          url: uploaded.url,
          fileKey: uploaded.key,
          order: prev.length,
          alt: croppedFile.name,
        },
      ]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const addSampleImage = (sample: (typeof SAMPLE_UPLOAD_LIBRARY)[number]) => {
    if (images.length >= 4) {
      toast.error("Maximum 4 images per post.");
      return;
    }
    setImages((prev) => [
      ...prev,
      {
        id: `img_sample_${Date.now()}`,
        url: sample.url,
        fileKey: `seed_${Date.now()}`,
        order: prev.length,
        alt: sample.alt,
      },
    ]);
    setShowSamplePicker(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updatePost({
        postId: post.id,
        content,
        images,
      });
      if (res.ok) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <div className="flex items-center justify-between gap-2 pr-6">
          <DialogTitle className="text-base font-bold">Edit Post</DialogTitle>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
              expired
                ? "bg-destructive/10 text-destructive"
                : "bg-accent text-primary"
            )}
          >
            <Clock className="size-3.5" />
            {formatRemainingEditTime(remainingMs)}
          </span>
        </div>
        <DialogDescription>
          Update text or replace/remove images within 1 hour of publishing. Edited posts show an &ldquo;Edited&rdquo; badge.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={expired}
            placeholder="Write something..."
            rows={4}
            maxLength={520}
            className="resize-none rounded-xl bg-muted/40 text-sm focus-visible:bg-card"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {images.length} / 4 images attached
            </span>
            <span
              className={cn(
                "tabular-nums font-medium",
                charCount > 500
                  ? "text-destructive"
                  : charCount > 450
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground"
              )}
            >
              {charCount}/500
            </span>
          </div>
        </div>

        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.alt || `Attachment ${idx + 1}`}
                  className="size-full object-cover"
                />
                <button
                  type="button"
                  disabled={expired}
                  onClick={() =>
                    setImages((prev) => prev.filter((item) => item.id !== img.id))
                  }
                  aria-label="Remove image"
                  className="absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {images.length < 4 && !expired && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl"
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin text-primary" />
              ) : (
                <ImagePlus className="size-4 text-primary" />
              )}
              {uploading ? "Uploading..." : "Upload photo"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowSamplePicker((s) => !s)}
              className="rounded-xl text-muted-foreground"
            >
              <Sparkles className="size-3.5 text-primary" />
              Sample gallery
            </Button>
          </div>
        )}

        {showSamplePicker && (
          <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-border bg-muted/40 p-2">
            {SAMPLE_UPLOAD_LIBRARY.map((sample) => (
              <button
                key={sample.url}
                type="button"
                onClick={() => addSampleImage(sample)}
                className="group relative aspect-square overflow-hidden rounded-lg border border-transparent hover:border-primary"
                title={sample.label}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sample.url}
                  alt={sample.alt}
                  className="size-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        <DialogFooter className="mt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="rounded-xl"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!canSave}
            className="rounded-xl font-semibold"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Save Changes"}
          </Button>
        </DialogFooter>
      </form>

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
          description="Zoom and drag to choose the exact part of the photo to include."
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
    </>
  );
}

export function EditPostDialog({ post, open, onOpenChange }: EditPostDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl p-5">
        {open && (
          <EditPostForm
            key={`${post.id}-${post.editedAt ?? "init"}`}
            post={post}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
