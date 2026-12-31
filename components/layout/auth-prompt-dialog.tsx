"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSocialStore } from "@/components/providers/social-store";

const AuthCardForm = dynamic(
  () =>
    import("@/components/auth/auth-card-form").then((m) => m.AuthCardForm),
  { ssr: false }
);

export function AuthPromptDialog() {
  const {
    authPromptOpen,
    setAuthPromptOpen,
    authPromptMode,
    authPromptReason,
  } = useSocialStore();

  return (
    <Dialog open={authPromptOpen} onOpenChange={setAuthPromptOpen}>
      <DialogContent className="sm:max-w-[430px] max-h-[92dvh] overflow-y-auto rounded-3xl border border-border/80 bg-card p-6 shadow-2xl">
        <DialogTitle className="sr-only">
          {authPromptMode === "sign-up"
            ? "Create your Socialize account"
            : "Sign in to Socialize"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Sign in or register with Google or email on Socialize.
        </DialogDescription>
        {authPromptOpen && (
          <AuthCardForm
            key={`${authPromptMode}-${authPromptReason}`}
            initialMode={authPromptMode}
            reason={authPromptReason || undefined}
            compact
            onSuccess={() => setAuthPromptOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
