"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  User as UserIcon,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useSocialStore } from "@/components/providers/social-store";
import { formatCompactNumber } from "@/lib/format";
import type { VerificationRequestDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

type FilterStatus = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

interface AdminCounts {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
}

function formatDate(isoOrDate: string): string {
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

function computeAge(dob: string): number | null {
  const [y, m, d] = dob.split("-").map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const monthDiff = now.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < d)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function AdminVerificationsPanel() {
  const { currentUser, isAuthenticated, loading: storeLoading, openAuthModal, refreshBootstrap } =
    useSocialStore();

  const [statusFilter, setStatusFilter] = useState<FilterStatus>("PENDING");
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<VerificationRequestDTO[]>([]);
  const [counts, setCounts] = useState<AdminCounts>({
    pending: 0,
    approved: 0,
    rejected: 0,
    total: 0,
  });
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const loadQueue = useCallback(async (status: FilterStatus) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/verifications?status=${encodeURIComponent(status)}`,
        { cache: "no-store", credentials: "same-origin" }
      );
      if (res.status === 403 || res.status === 401) {
        setAccessDenied(true);
        return;
      }
      if (!res.ok) {
        toast.error("Failed to load verification applications.");
        return;
      }
      const data = (await res.json()) as {
        counts: AdminCounts;
        requests: VerificationRequestDTO[];
      };
      setAccessDenied(false);
      setCounts(data.counts);
      setRequests(data.requests);
    } catch {
      toast.error("Could not load verification queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (storeLoading || !isAuthenticated || !currentUser?.isAdmin) return;
    let cancelled = false;
    const controller = new AbortController();

    async function fetchInitial() {
      try {
        const res = await fetch(
          `/api/admin/verifications?status=${encodeURIComponent(statusFilter)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );
        if (cancelled) return;
        if (res.status === 403 || res.status === 401) {
          setAccessDenied(true);
          return;
        }
        if (!res.ok) {
          toast.error("Failed to load verification applications.");
          return;
        }
        const data = (await res.json()) as {
          counts: AdminCounts;
          requests: VerificationRequestDTO[];
        };
        if (cancelled) return;
        setAccessDenied(false);
        setCounts(data.counts);
        setRequests(data.requests);
      } catch {
        if (!cancelled) {
          toast.error("Could not load verification queue.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchInitial();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [currentUser?.isAdmin, isAuthenticated, statusFilter, storeLoading]);

  const handleDecision = async (
    requestId: string,
    action: "approve" | "reject" | "revoke"
  ) => {
    setBusyId(requestId);
    try {
      const res = await fetch(`/api/admin/verifications/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          adminNote: notesById[requestId]?.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        toast.error(errData.error || "Could not update request.");
        return;
      }

      toast.success(
        action === "approve"
          ? "Approved — user now has the verified badge!"
          : action === "revoke"
          ? "Verified badge revoked."
          : "Application rejected."
      );
      await Promise.all([loadQueue(statusFilter), refreshBootstrap()]);
    } catch {
      toast.error("Network error while reviewing request.");
    } finally {
      setBusyId(null);
    }
  };

  if (storeLoading) {
    return <div className="surface-card h-80 animate-pulse" />;
  }

  if (!isAuthenticated || !currentUser) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Admin Sign-In Required
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Sign in with an administrator account to review verification
          applications.
        </p>
        <Button
          type="button"
          onClick={() => openAuthModal("sign-in", "open admin verifications")}
          className="mt-5 rounded-full px-6 font-semibold"
        >
          Sign In
        </Button>
      </div>
    );
  }

  if (accessDenied || !currentUser.isAdmin) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <ShieldAlert className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Admin Access Only
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Your account doesn&apos;t have permission to review verification
          applications. To apply for a verified badge, open Account Settings.
        </p>
        <Link
          href="/settings?tab=verification"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "mt-5 rounded-full px-5 font-semibold"
          )}
        >
          Apply for Verification
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: FilterStatus; label: string; count: number }> = [
    { id: "PENDING", label: "Pending", count: counts.pending },
    { id: "APPROVED", label: "Approved", count: counts.approved },
    { id: "REJECTED", label: "Rejected", count: counts.rejected },
    { id: "ALL", label: "All", count: counts.total },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="surface-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
              <BadgeCheck className="size-5 text-sky-500" />
              Verification Applications
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review submitted full names, dates of birth, and identity pictures
              before granting the verified badge.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadQueue(statusFilter)}
            className="rounded-full text-xs font-semibold"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Refresh
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Filter verification requests"
          className="mt-4 flex flex-wrap gap-2"
        >
          {tabs.map((t) => {
            const active = statusFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{t.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-card text-foreground"
                  )}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex flex-col gap-3">
          <div className="surface-card h-56 animate-pulse" />
          <div className="surface-card h-56 animate-pulse" />
        </div>
      ) : requests.length === 0 ? (
        <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
          <BadgeCheck className="size-8 text-muted-foreground/50" />
          <h2 className="mt-3 text-base font-bold text-foreground">
            No {statusFilter === "ALL" ? "" : statusFilter.toLowerCase()}{" "}
            applications
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {statusFilter === "PENDING"
              ? "You're all caught up! New user applications will appear here."
              : "Nothing matches this filter yet."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {requests.map((req) => {
            const age = computeAge(req.dateOfBirth);
            const isBusy = busyId === req.id;
            const applicant = req.user;

            return (
              <article
                key={req.id}
                className="surface-card flex flex-col gap-4 p-4 sm:p-5"
              >
                {/* Applicant Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {applicant && (
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href={`/profile/${applicant.username}`}>
                        <UserAvatar
                          src={applicant.avatarUrl}
                          name={applicant.name}
                          size="md"
                        />
                      </Link>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/profile/${applicant.username}`}
                            className="inline-flex items-center gap-1 text-sm font-bold text-foreground hover:text-primary"
                          >
                            <span>{applicant.name}</span>
                            <VerifiedBadge
                              verified={applicant.isVerified}
                              size="sm"
                            />
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            @{applicant.username}
                          </span>
                          <Link
                            href={`/profile/${applicant.username}`}
                            aria-label="Open profile"
                            className="text-muted-foreground hover:text-primary"
                          >
                            <ExternalLink className="size-3.5" />
                          </Link>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {applicant.email} ·{" "}
                          {formatCompactNumber(applicant.followersCount)}{" "}
                          followers ·{" "}
                          {formatCompactNumber(applicant.postsCount)} posts
                        </p>
                      </div>
                    </div>
                  )}

                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold",
                      req.status === "APPROVED"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : req.status === "REJECTED"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    )}
                  >
                    {req.status === "PENDING" && <Clock className="size-3" />}
                    {req.status === "APPROVED" && <Check className="size-3" />}
                    {req.status === "REJECTED" && <X className="size-3" />}
                    {req.status}
                  </span>
                </div>

                {/* Submitted Details */}
                <div className="grid gap-3 rounded-2xl border border-border/80 bg-muted/35 p-3.5 sm:grid-cols-3">
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <UserIcon className="size-3" />
                      Full Name
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-foreground">
                      {req.fullName}
                    </p>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Calendar className="size-3" />
                      Date of Birth
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-foreground">
                      {formatDate(req.dateOfBirth)}
                      {age !== null && (
                        <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                          ({age} yrs)
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Clock className="size-3" />
                      Applied On
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {formatDate(req.createdAt)}
                    </p>
                  </div>
                </div>

                {/* Submitted Photos */}
                <div>
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">
                    Uploaded Pictures ({req.photos.length}) — click to inspect
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {req.photos.map((photo, index) => (
                      <button
                        key={photo.key}
                        type="button"
                        onClick={() => photo.url && setPreviewPhoto(photo.url)}
                        className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {photo.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photo.url}
                            alt={`${req.fullName} verification photo ${index + 1}`}
                            className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-xs text-muted-foreground">
                            Unavailable
                          </span>
                        )}
                        <span className="absolute right-2 bottom-2 inline-flex size-7 items-center justify-center rounded-full bg-black/65 text-white opacity-85 transition-opacity group-hover:opacity-100">
                          <ZoomIn className="size-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Review Controls */}
                {req.status === "PENDING" ? (
                  <div className="flex flex-col gap-3 border-t border-border/70 pt-3.5 sm:flex-row sm:items-center">
                    <Input
                      type="text"
                      value={notesById[req.id] ?? ""}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional note (e.g. reason if rejecting)..."
                      maxLength={300}
                      className="h-9 flex-1 rounded-xl text-xs"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleDecision(req.id, "reject")}
                        className="rounded-full border-destructive/35 px-4 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        {isBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <X className="size-3.5" />
                        )}
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleDecision(req.id, "approve")}
                        className="rounded-full bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        {isBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <BadgeCheck className="size-3.5" />
                        )}
                        Approve &amp; Verify
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                    <div>
                      {req.reviewedAt && (
                        <span>
                          Reviewed on {formatDate(req.reviewedAt)}
                          {req.reviewedBy
                            ? ` by @${req.reviewedBy.username}`
                            : ""}
                        </span>
                      )}
                      {req.adminNote && (
                        <p className="mt-0.5 text-foreground/85">
                          Note: {req.adminNote}
                        </p>
                      )}
                    </div>

                    {req.status === "APPROVED" && applicant?.isVerified && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleDecision(req.id, "revoke")}
                        className="h-8 rounded-full border-destructive/35 px-3.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                      >
                        Revoke Badge
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Photo Inspection Lightbox */}
      {previewPhoto && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setPreviewPhoto(null);
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="max-w-3xl border-none bg-black/95 p-4 text-white shadow-2xl sm:max-w-3xl"
          >
            <DialogTitle className="sr-only">
              Verification picture preview
            </DialogTitle>
            <div className="relative flex items-center justify-center">
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                aria-label="Close preview"
                className="absolute top-2 right-2 z-20 inline-flex size-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="size-5" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhoto}
                alt="Verification photo full size"
                className="max-h-[82vh] max-w-full rounded-xl object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
