"use client";

import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  EyeOff,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Shield,
  ShieldAlert,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
  User as UserIcon,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSocialStore } from "@/components/providers/social-store";
import { cn } from "@/lib/utils";

const EditProfileDialog = dynamic(
  () =>
    import("@/components/profile/edit-profile-dialog").then(
      (m) => m.EditProfileDialog
    ),
  { ssr: false }
);

const VerificationTab = dynamic(
  () =>
    import("@/components/verification/verification-tab").then(
      (m) => m.VerificationTab
    ),
  { ssr: false }
);

type SettingsTab =
  | "preferences"
  | "verification"
  | "privacy"
  | "security"
  | "danger";

function SettingsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const {
    currentUser,
    isAuthenticated,
    devices,
    loadDevices,
    revokeDevice,
    updatePrivacySettings,
    updateAccountEmail,
    openAuthModal,
    signOut,
    deleteAccount,
  } = useSocialStore();

  useEffect(() => {
    if (isAuthenticated) {
      void loadDevices();
    }
  }, [isAuthenticated, loadDevices]);

  const initialTabParam = searchParams.get("tab");
  const initialTab: SettingsTab =
    initialTabParam === "verification" ||
    initialTabParam === "privacy" ||
    initialTabParam === "security" ||
    initialTabParam === "danger"
      ? initialTabParam
      : "preferences";

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [savingPrivacyKey, setSavingPrivacyKey] = useState<
    "hideFollowers" | "hideFollowing" | null
  >(null);
  const [newEmail, setNewEmail] = useState(currentUser?.email ?? "");
  const [googleConnected, setGoogleConnected] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  if (!isAuthenticated || !currentUser) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Sign in to manage your account
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Manage your profile privacy, email, connected accounts, active devices, theme, and account deletion.
        </p>
        <Button
          type="button"
          onClick={() => openAuthModal("sign-in", "manage your settings")}
          className="mt-5 rounded-full px-6 font-semibold"
        >
          Sign In
        </Button>
      </div>
    );
  }

  const handlePrivacyToggle = async (
    key: "hideFollowers" | "hideFollowing",
    nextValue: boolean
  ) => {
    if (savingPrivacyKey) return;
    setSavingPrivacyKey(key);
    try {
      await updatePrivacySettings({ [key]: nextValue });
    } finally {
      setSavingPrivacyKey(null);
    }
  };

  const handleEmailSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateAccountEmail(newEmail);
    if (!res.ok && res.error) toast.error(res.error);
  };

  const handleAccountDelete = async () => {
    if (confirmText !== "DELETE") {
      toast.error('Please type "DELETE" to confirm account deletion.');
      return;
    }
    setDeleteDialogOpen(false);
    await deleteAccount();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header + Sub-tabs */}
      <div className="surface-card p-4 sm:p-5">
        <h1 className="text-lg font-bold text-foreground">Account &amp; Settings</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Manage your profile, appearance, connected sign-in methods, and active sessions.
        </p>

        <div
          role="tablist"
          aria-label="Settings sections"
          className="mt-4 flex flex-wrap gap-2"
        >
          {[
            { id: "preferences" as const, label: "Profile & Theme", icon: UserIcon },
            { id: "verification" as const, label: "Verification", icon: BadgeCheck },
            { id: "privacy" as const, label: "Privacy", icon: Shield },
            { id: "security" as const, label: "Email, Accounts & Devices", icon: Link2 },
            { id: "danger" as const, label: "Danger Zone", icon: ShieldAlert },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? item.id === "danger"
                      ? "bg-destructive text-white"
                      : "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Profile & Appearance */}
      {tab === "preferences" && (
        <div className="flex flex-col gap-4">
          <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-sm font-bold text-foreground">Public Profile</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                @{currentUser.username} · Display name, avatar, banner, bio, location, and website.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditProfileOpen(true)}
              className="rounded-full px-4 font-semibold"
            >
              Edit Profile Info
            </Button>
          </section>

          <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-sm font-bold text-foreground">Appearance</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Choose Light, Dark, or follow your device&apos;s System theme.
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 min-w-[148px] justify-between rounded-full px-4 font-semibold"
                  />
                }
              >
                <span className="inline-flex items-center gap-2">
                  {mounted && theme === "light" ? (
                    <>
                      <Sun className="size-4 text-amber-500" />
                      Light
                    </>
                  ) : mounted && theme === "dark" ? (
                    <>
                      <Moon className="size-4 text-primary" />
                      Dark
                    </>
                  ) : (
                    <>
                      <Monitor className="size-4 text-muted-foreground" />
                      System
                    </>
                  )}
                </span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 rounded-xl p-1">
                {[
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                  { id: "system", label: "System", icon: Monitor },
                ].map((mode) => {
                  const Icon = mode.icon;
                  const selected = mounted && theme === mode.id;
                  return (
                    <DropdownMenuItem
                      key={mode.id}
                      onClick={() => setTheme(mode.id)}
                      className={cn(
                        "flex items-center justify-between rounded-lg",
                        selected && "bg-accent text-accent-foreground font-semibold"
                      )}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="size-4" />
                        {mode.label}
                      </span>
                      {selected && <Check className="size-3.5" />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </section>

          <section className="surface-card flex items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-sm font-bold text-foreground">Sign Out</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                End your session on this browser and switch to read-only guest mode.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                signOut();
                router.push("/");
              }}
              className="rounded-full px-4 font-semibold"
            >
              <LogOut className="size-3.5" />
              Sign Out
            </Button>
          </section>
        </div>
      )}

      {/* Tab: Verification Badge */}
      {tab === "verification" && (
        <div className="flex flex-col gap-4">
          <VerificationTab />

          {currentUser.isAdmin && (
            <section className="surface-card flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Admin Verification Queue
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Review pending user verification requests and grant or revoke
                  verified badges.
                </p>
              </div>
              <Link
                href="/admin/verifications"
                className={cn(
                  buttonVariants({ variant: "default", size: "sm" }),
                  "rounded-full px-4 font-semibold"
                )}
              >
                <BadgeCheck className="size-3.5" />
                Open Admin Review
              </Link>
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Privacy */}
      {tab === "privacy" && (
        <div className="flex flex-col gap-4">
          <section className="surface-card p-5">
            <div className="flex items-center gap-2">
              <Shield className="size-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">
                Profile Connections Privacy
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Choose whether other people can view your followers and following lists from your profile. Your follower and following counts will always remain visible, and you can always view your own lists.
            </p>

            <div className="mt-4 flex flex-col gap-3">
              {/* Hide Followers List */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/80 bg-muted/30 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-card border border-border/60 text-primary">
                    <Users className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Hide followers list
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Keep your followers count visible, but show other users a &ldquo;User privacy protected&rdquo; message when they click your followers.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(currentUser.hideFollowers)}
                  aria-label="Hide followers list"
                  disabled={savingPrivacyKey !== null}
                  onClick={() =>
                    void handlePrivacyToggle(
                      "hideFollowers",
                      !Boolean(currentUser.hideFollowers)
                    )
                  }
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-60",
                    currentUser.hideFollowers
                      ? "bg-primary"
                      : "bg-muted-foreground/30"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-transform",
                      currentUser.hideFollowers
                        ? "translate-x-5"
                        : "translate-x-0"
                    )}
                  />
                </button>
              </div>

              {/* Hide Following List */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/80 bg-muted/30 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-card border border-border/60 text-primary">
                    <EyeOff className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Hide following list
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Keep your following count visible, but show other users a &ldquo;User privacy protected&rdquo; message when they click who you follow.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(currentUser.hideFollowing)}
                  aria-label="Hide following list"
                  disabled={savingPrivacyKey !== null}
                  onClick={() =>
                    void handlePrivacyToggle(
                      "hideFollowing",
                      !Boolean(currentUser.hideFollowing)
                    )
                  }
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-60",
                    currentUser.hideFollowing
                      ? "bg-primary"
                      : "bg-muted-foreground/30"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-transform",
                      currentUser.hideFollowing
                        ? "translate-x-5"
                        : "translate-x-0"
                    )}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: Email, Connected Accounts & Active Devices */}
      {tab === "security" && (
        <div className="flex flex-col gap-4">
          {/* Primary Email (Neon Auth single changeable primary email) */}
          <section className="surface-card p-5">
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">Primary Email Address</h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Used for 6-digit login verification codes and password resets. Changing email requires verifying the new address.
            </p>
            <form onSubmit={handleEmailSave} className="mt-3.5 flex flex-col gap-2.5 sm:flex-row">
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
                className="h-10 flex-1 rounded-xl"
              />
              <Button type="submit" className="h-10 rounded-xl px-5 font-semibold">
                Update Email
              </Button>
            </form>
          </section>

          {/* Connected OAuth Accounts */}
          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-foreground">Connected Accounts</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Link Google for one-tap sign-in powered by Neon Auth.
            </p>

            <div className="mt-3.5 flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/35 p-3.5">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-card shadow-2xs border border-border/60">
                  <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.09 3.57-5.16 3.57-8.64Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
                    />
                  </svg>
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">Google</p>
                    {googleConnected && (
                      <Badge variant="secondary" className="gap-1 rounded-full text-[10px] text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-3" />
                        Connected
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {googleConnected ? currentUser.email : "Not linked"}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant={googleConnected ? "outline" : "default"}
                size="sm"
                onClick={async () => {
                  const { authClient } = await import("@/lib/auth/client");
                  const linkSocial = (
                    authClient as unknown as {
                      linkSocial?: (args: {
                        provider: string;
                        callbackURL?: string;
                      }) => Promise<{ error?: { message?: string } }>;
                    }
                  ).linkSocial;
                  if (!googleConnected && typeof linkSocial === "function") {
                    const res = await linkSocial({
                      provider: "google",
                      callbackURL: "/settings",
                    });
                    if (res?.error) {
                      toast.error(res.error.message || "Could not link Google.");
                      return;
                    }
                  }
                  setGoogleConnected((prev) => !prev);
                }}
                className="rounded-full text-xs font-semibold"
              >
                {googleConnected ? "Disconnect" : "Connect"}
              </Button>
            </div>
          </section>

          {/* Active Devices / Sessions */}
          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-foreground">Active Devices &amp; Sessions</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review devices currently signed into your Socialize account and revoke any you don&apos;t recognize.
            </p>

            <div className="mt-3.5 flex flex-col gap-2.5">
              {devices.map((dev) => {
                const Icon = dev.device.includes("iPhone")
                  ? Smartphone
                  : dev.device.includes("iPad")
                  ? Tablet
                  : Laptop;
                return (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/35 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-card border border-border/60 text-muted-foreground">
                        <Icon className="size-4" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {dev.device}
                          </p>
                          {dev.isCurrent && (
                            <Badge className="rounded-full bg-primary/15 text-[10px] font-semibold text-primary hover:bg-primary/15">
                              This device
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {dev.browser} · {dev.location} · {dev.lastActive}
                        </p>
                      </div>
                    </div>

                    {!dev.isCurrent && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => revokeDevice(dev.id)}
                        className="rounded-full text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: Danger Zone */}
      {tab === "danger" && (
        <section className="surface-card border-destructive/30 p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <Trash2 className="size-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-sm font-bold text-destructive">Delete Account</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Permanently deletes your profile, all posts, comments, likes, reposts, bookmarks, notifications, and uploaded images from UploadThing and Neon Postgres. This action cannot be undone.
              </p>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirmText("");
                  setDeleteDialogOpen(true);
                }}
                className="mt-4 rounded-full bg-destructive px-5 font-semibold text-white hover:bg-destructive/90"
              >
                Delete My Account
              </Button>
            </div>
          </div>
        </section>
      )}

      {editProfileOpen && (
        <EditProfileDialog
          user={currentUser}
          open={editProfileOpen}
          onOpenChange={setEditProfileOpen}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              All of your posts, images, comments, and profile data will be erased permanently. Type{" "}
              <strong className="font-mono text-foreground">DELETE</strong> below to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
            className="rounded-xl font-mono"
          />
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleAccountDelete}
              disabled={confirmText !== "DELETE"}
              className="rounded-xl bg-destructive text-white hover:bg-destructive/90"
            >
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="surface-card h-80 animate-pulse" />}>
      <SettingsPageInner />
    </Suspense>
  );
}
