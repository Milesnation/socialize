"use client";

import React, { useEffect, useState } from "react";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function detectIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && !isOtherIosBrowser;
}

function getPromptStorageKey(userId: string): string {
  return `socialize:pwa-install-prompted:v1:${userId}`;
}

export function PwaInstallPrompt() {
  const { currentUser, isAuthenticated } = useSocialStore();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);

  // Register Service Worker + listen for beforeinstallprompt across browsers
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setVisible(false);
      toast.success("Socialize added to your home screen!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  // Show once for a first-time signed-in user (when not already installed)
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    if (isRunningStandalone()) return;

    const key = getPromptStorageKey(currentUser.id);
    try {
      if (window.localStorage.getItem(key) === "1") return;
    } catch {
      return;
    }

    const timer = setTimeout(() => {
      setIsIosSafari(detectIosSafari());
      setVisible(true);
    }, 1500);

    return () => clearTimeout(timer);
  }, [currentUser, isAuthenticated]);

  if (!visible || !currentUser) return null;

  const markPrompted = () => {
    try {
      window.localStorage.setItem(getPromptStorageKey(currentUser.id), "1");
    } catch {
      // ignore storage errors
    }
  };

  const handleDismiss = () => {
    markPrompted();
    setVisible(false);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) {
      handleDismiss();
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      markPrompted();
      setDeferredPrompt(null);
      setVisible(false);
      if (choice.outcome === "accepted") {
        toast.success("Installing Socialize to your home screen...");
      }
    } catch {
      markPrompted();
      setVisible(false);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Add Socialize to Home Screen"
      className="fixed inset-x-3 bottom-4 z-50 mx-auto max-w-md animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[390px]"
    >
      <div className="surface-card border border-primary/20 p-4 shadow-2xl shadow-slate-950/15 dark:shadow-black/50">
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Socialize app icon"
            className="size-12 shrink-0 rounded-2xl shadow-sm"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Add Socialize to Home Screen
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Open Socialize full-screen with faster loading — just like a native app.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss install prompt"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {deferredPrompt ? (
              <div className="mt-3 flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={installing}
                  onClick={() => void handleInstall()}
                  className="h-9 rounded-full px-4 text-xs font-semibold shadow-sm shadow-primary/20"
                >
                  <Download className="size-3.5" />
                  {installing ? "Installing..." : "Add to Home Screen"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleDismiss}
                  className="h-9 rounded-full px-3 text-xs text-muted-foreground"
                >
                  Not now
                </Button>
              </div>
            ) : isIosSafari ? (
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex flex-col gap-1.5 rounded-xl bg-muted/65 px-3 py-2 text-xs text-foreground">
                  <div className="flex items-center gap-2">
                    <Share className="size-3.5 shrink-0 text-primary" />
                    <span>
                      1. Tap the <strong>Share</strong> button in Safari
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <PlusSquare className="size-3.5 shrink-0 text-primary" />
                    <span>
                      2. Select <strong>Add to Home Screen</strong>
                    </span>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleDismiss}
                    className="h-8 rounded-full px-4 text-xs font-semibold"
                  >
                    Got it
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 rounded-xl bg-muted/65 px-3 py-2 text-xs text-foreground">
                  <Smartphone className="size-3.5 shrink-0 text-primary" />
                  <span>
                    Open your browser menu and tap{" "}
                    <strong>Add to Home Screen</strong> or{" "}
                    <strong>Install App</strong>.
                  </span>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleDismiss}
                    className="h-8 rounded-full px-4 text-xs font-semibold"
                  >
                    Got it
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
