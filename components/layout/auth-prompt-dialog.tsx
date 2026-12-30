"use client";

import React from "react";
import Link from "next/link";
import { Mail, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

export function AuthPromptDialog() {
  const { authPromptOpen, setAuthPromptOpen, authPromptReason } =
    useSocialStore();

  return (
    <Dialog open={authPromptOpen} onOpenChange={setAuthPromptOpen}>
      <DialogContent className="sm:max-w-[400px] rounded-2xl p-6">
        <DialogHeader className="items-center text-center">
          <div className="mb-1 inline-flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <Sparkles className="size-6" />
          </div>
          <DialogTitle className="text-lg font-bold">
            Sign in to {authPromptReason}
          </DialogTitle>
          <DialogDescription className="text-center text-sm">
            Continue with Google or email &amp; 6-digit verification code to join the conversation on Socialize.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 flex flex-col gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void authClient.signIn.social({
                provider: "google",
                callbackURL: "/",
              });
            }}
            className="h-10 w-full rounded-xl font-semibold"
          >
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
            Continue with Google
          </Button>

          <Link
            href="/auth/sign-in"
            onClick={() => setAuthPromptOpen(false)}
            className={cn(
              buttonVariants({ variant: "default" }),
              "h-10 w-full rounded-xl font-semibold"
            )}
          >
            <Mail className="size-4" />
            Sign in with Email &amp; Code
          </Link>

          <p className="mt-1 text-center text-xs text-muted-foreground">
            New to Socialize?{" "}
            <Link
              href="/auth/sign-up"
              onClick={() => setAuthPromptOpen(false)}
              className="font-semibold text-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
