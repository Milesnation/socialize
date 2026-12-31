"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Camera, ImageIcon, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  AVATAR_ASPECT_PRESETS,
  BANNER_ASPECT_PRESETS,
} from "@/lib/crop-presets";
import { useSocialStore } from "@/components/providers/social-store";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import type { UserProfile } from "@/lib/types";

const ImageCropDialog = dynamic(
  () =>
    import("@/components/ui/image-crop-dialog").then((m) => m.ImageCropDialog),
  { ssr: false }
);

interface EditProfileDialogProps {
  user: UserProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditProfileForm({
  user,
  onClose,
}: {
  user: UserProfile;
  onClose: () => void;
}) {
  const router = useRouter();
  const { updateProfile } = useSocialStore();

  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? "");
  const [location, setLocation] = useState(user.location ?? "");
  const [website, setWebsite] = useState(user.website ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatarUrl);
  const avatarKeyRef = useRef<string | null | undefined>(undefined);
  const [bannerUrl, setBannerUrl] = useState<string | null>(user.bannerUrl);
  const bannerKeyRef = useRef<string | null | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingCrop, setPendingCrop] = useState<{
    file: File;
    folder: "avatars" | "banners";
  } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const handleImagePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    folder: "avatars" | "banners"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("Image must be 20 MB or smaller.");
      return;
    }
    setError(null);
    setPendingCrop({ file, folder });
  };

  const handleCropConfirm = async (croppedFile: File) => {
    if (!pendingCrop) return;
    const { folder } = pendingCrop;
    setPendingCrop(null);
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFileToNeonStorage(croppedFile, folder);
      if (folder === "avatars") {
        setAvatarUrl(uploaded.url);
        avatarKeyRef.current = uploaded.key;
      } else {
        setBannerUrl(uploaded.url);
        bannerKeyRef.current = uploaded.key;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await updateProfile({
        name,
        username,
        bio,
        location,
        website,
        avatarUrl,
        avatarKey: avatarKeyRef.current,
        bannerUrl,
        bannerKey: bannerKeyRef.current,
      });
      if (!res.ok) {
        setError(res.error ?? "Unable to update profile.");
        return;
      }
      onClose();
      if (res.username && res.username !== user.username) {
        router.replace(`/profile/${res.username}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-base font-bold">Edit Profile</DialogTitle>
        <DialogDescription>
          Customize your public profile details, avatar, and cover banner.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="relative">
          <div className="relative h-32 w-full overflow-hidden rounded-2xl bg-gradient-to-r from-sky-200 via-blue-100 to-indigo-100 dark:from-zinc-900 dark:via-neutral-950 dark:to-black">
            {bannerUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bannerUrl}
                alt="Cover banner preview"
                className="size-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-black/25" />
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleImagePick(e, "banners")}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => bannerInputRef.current?.click()}
              className="absolute top-1/2 left-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/75"
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ImageIcon className="size-3.5" />
              )}
              Change Banner
            </button>
          </div>

          <div className="relative -mt-10 ml-4 inline-block">
            <UserAvatar
              src={avatarUrl}
              name={name || user.name}
              size="xl"
              className="ring-4 ring-card"
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleImagePick(e, "avatars")}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Change avatar"
              className="absolute right-0 bottom-0 inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-card hover:bg-primary/90"
            >
              <Camera className="size-4" />
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-foreground">Display Name</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              className="rounded-xl"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-foreground">Username</span>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                @
              </span>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={30}
                required
                className="rounded-xl pl-7"
              />
            </div>
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">Bio</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {bio.length}/200
            </span>
          </div>
          <Textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="Tell people what you create or care about..."
            className="resize-none rounded-xl"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-foreground">Location</span>
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={60}
              placeholder="San Francisco, CA"
              className="rounded-xl"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-foreground">Website</span>
            <Input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              maxLength={200}
              placeholder="https://yoursite.com"
              className="rounded-xl"
            />
          </label>
        </div>

        <DialogFooter>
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
            disabled={uploading || saving}
            className="rounded-xl font-semibold"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Save Profile"}
          </Button>
        </DialogFooter>
      </form>

      {pendingCrop && (
        <ImageCropDialog
          file={pendingCrop.file}
          open={Boolean(pendingCrop)}
          onOpenChange={(next) => {
            if (!next) setPendingCrop(null);
          }}
          title={
            pendingCrop.folder === "avatars"
              ? "Frame Profile Photo"
              : "Frame Cover Banner"
          }
          description="Zoom and drag to position the visible portion of your image."
          confirmLabel={
            pendingCrop.folder === "avatars" ? "Use Avatar" : "Use Banner"
          }
          presets={
            pendingCrop.folder === "avatars"
              ? AVATAR_ASPECT_PRESETS
              : BANNER_ASPECT_PRESETS
          }
          circularMask={pendingCrop.folder === "avatars"}
          maxOutputPx={pendingCrop.folder === "avatars" ? 600 : 1600}
          onConfirm={handleCropConfirm}
        />
      )}
    </>
  );
}

export function EditProfileDialog({
  user,
  open,
  onOpenChange,
}: EditProfileDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto rounded-2xl p-5">
        {open && (
          <EditProfileForm
            key={`${user.id}-${user.username}-${user.name}`}
            user={user}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
