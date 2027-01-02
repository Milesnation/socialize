"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  Lock,
  Trash2,
  User as UserIcon,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { useSocialStore } from "@/components/providers/social-store";
import { uploadFileToNeonStorage } from "@/lib/upload-client";
import type { VerificationRequestDTO } from "@/lib/types";

interface UploadedPhotoDraft {
  key: string;
  url: string;
}

interface VerificationStatusResponse {
  isVerified: boolean;
  verifiedAt: string | null;
  latestRequest: VerificationRequestDTO | null;
}

function getMaxDobDateString(): string {
  const now = new Date();
  const cutoff = new Date(
    Date.UTC(now.getUTCFullYear() - 13, now.getUTCMonth(), now.getUTCDate())
  );
  return cutoff.toISOString().slice(0, 10);
}

function formatReadableDate(isoOrDate: string): string {
  const parsed = new Date(
    isoOrDate.length === 10 ? `${isoOrDate}T00:00:00Z` : isoOrDate
  );
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function VerificationTab() {
  const { currentUser, refreshBootstrap } = useSocialStore();

  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] =
    useState<VerificationStatusResponse | null>(null);

  const [fullName, setFullName] = useState(currentUser?.name ?? "");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [photos, setPhotos] = useState<UploadedPhotoDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadStatus() {
      try {
        const res = await fetch("/api/verification", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as VerificationStatusResponse;
        if (!cancelled) {
          setStatusData(data);
        }
      } catch {
        // ignore transient error
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadStatus();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!selected.length) return;

    const slotsLeft = 3 - photos.length;
    if (slotsLeft <= 0) {
      toast.error("You can upload up to 3 pictures.");
      return;
    }

    const batch = selected.slice(0, slotsLeft);
    setUploading(true);
    setErrorMsg(null);
    try {
      const uploadedList: UploadedPhotoDraft[] = [];
      for (const file of batch) {
        if (file.size > 4 * 1024 * 1024) {
          toast.error(`${file.name} exceeds the 4 MB image limit.`);
          continue;
        }
        const uploaded = await uploadFileToNeonStorage(file, "verifications");
        uploadedList.push({ key: uploaded.key, url: uploaded.url });
      }
      if (uploadedList.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedList].slice(0, 3));
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to upload picture.";
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = (key: string) => {
    setPhotos((prev) => prev.filter((p) => p.key !== key));
    void fetch(`/api/upload?key=${encodeURIComponent(key)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = fullName.trim();
    if (cleanedName.length < 2) {
      setErrorMsg("Please enter your full legal name.");
      return;
    }
    if (!dateOfBirth) {
      setErrorMsg("Please select your date of birth.");
      return;
    }
    if (photos.length === 0) {
      setErrorMsg("Please upload at least one clear picture.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: cleanedName,
          dateOfBirth,
          photoKeys: photos.map((p) => p.key),
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        const msg = errData.error || "Could not submit application.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      const data = (await res.json()) as { request: VerificationRequestDTO };
      setStatusData({
        isVerified: false,
        verifiedAt: null,
        latestRequest: data.request,
      });
      setPhotos([]);
      toast.success("Verification application submitted for admin review!");
      void refreshBootstrap();
    } catch {
      setErrorMsg("Network error while submitting application.");
      toast.error("Could not submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="surface-card h-64 animate-pulse" />;
  }

  const isVerified = Boolean(
    statusData?.isVerified || currentUser?.isVerified
  );
  const latest = statusData?.latestRequest ?? null;

  if (isVerified) {
    return (
      <section className="surface-card p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12">
            <VerifiedBadge verified size="lg" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-foreground">
                Your account is verified
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-3" />
                Active Badge
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Your verified badge is displayed beside your name across posts,
              comments, messages, and your profile.
              {statusData?.verifiedAt && (
                <> Verified on {formatReadableDate(statusData.verifiedAt)}.</>
              )}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (latest && latest.status === "PENDING") {
    return (
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Clock className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                Verification Application Under Review
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Submitted on {formatReadableDate(latest.createdAt)}. Once an
                admin approves your request, the verified badge will appear
                beside your name automatically.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
            Pending Review
          </span>
        </div>

        <div className="mt-5 grid gap-3 rounded-2xl border border-border/80 bg-muted/35 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Full Name
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {latest.fullName}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Date of Birth
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {formatReadableDate(latest.dateOfBirth)}
            </p>
          </div>
        </div>

        {latest.photos.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              Submitted Pictures ({latest.photos.length})
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {latest.photos.map((photo, index) => (
                <div
                  key={photo.key}
                  className="aspect-square overflow-hidden rounded-xl border border-border/80 bg-muted"
                >
                  {photo.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.url}
                      alt={`Submitted verification photo ${index + 1}`}
                      className="size-full object-cover"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="surface-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-500">
          <BadgeCheck className="size-5" />
        </div>
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-foreground">
            Apply for Verified Badge
            <VerifiedBadge verified size="sm" />
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Confirm your identity to get a verified badge beside your name.
            Provide your full name, date of birth, and upload 1–3 clear
            pictures. An admin will review and approve your request.
          </p>
        </div>
      </div>

      {latest && latest.status === "REJECTED" && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/5 p-3.5 text-xs">
          <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">
              Previous application was not approved
            </p>
            {latest.adminNote && (
              <p className="mt-0.5 text-foreground/85">
                Admin note: {latest.adminNote}
              </p>
            )}
            <p className="mt-1 text-muted-foreground">
              You can update your details and submit a new application below.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="verification-full-name"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <UserIcon className="size-3.5 text-muted-foreground" />
              Full Name
            </label>
            <Input
              id="verification-full-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Jordan Rivera"
              className="rounded-xl"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="verification-dob"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <Calendar className="size-3.5 text-muted-foreground" />
              Date of Birth
            </label>
            <Input
              id="verification-dob"
              type="date"
              required
              min="1900-01-01"
              max={getMaxDobDateString()}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="rounded-xl"
            />
          </div>
        </div>

        {/* Upload Pictures */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ImagePlus className="size-3.5 text-muted-foreground" />
              Upload Pictures ({photos.length}/3)
            </label>
            <span className="text-[11px] text-muted-foreground">
              JPG, PNG, or WebP · max 4 MB each
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {photos.map((photo, index) => (
              <div
                key={photo.key}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-border bg-muted"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={`Verification upload ${index + 1}`}
                  className="size-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(photo.key)}
                  aria-label={`Remove picture ${index + 1}`}
                  className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}

            {photos.length < 3 && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-border bg-muted/40 p-3 text-center text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/70 hover:text-foreground disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="size-5 animate-spin text-primary" />
                ) : (
                  <ImagePlus className="size-5 text-primary" />
                )}
                <span>{uploading ? "Uploading…" : "Add Picture"}</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
          >
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Lock className="size-3.5 shrink-0 text-primary" />
            Stored privately — only visible to you and Socialize admins.
          </p>

          <Button
            type="submit"
            disabled={uploading || submitting || photos.length === 0}
            className="rounded-full px-5 font-semibold"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                <BadgeCheck className="size-4" />
                Submit Application
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
