"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AuthCardForm, type AuthMode } from "@/components/auth/auth-card-form";
import { ThemeToggle } from "@/components/layout/theme-toggle";

function AuthPageInner() {
  const params = useParams<{ path: string }>();

  const initialMode: AuthMode =
    params.path === "sign-up"
      ? "sign-up"
      : params.path === "forgot-password" || params.path === "reset-password"
      ? "forgot-password"
      : "sign-in";

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-10 mobile-sky-backdrop">
      <div className="absolute top-4 left-4 right-4 mx-auto flex max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/90 px-3.5 py-2 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-card"
        >
          <ArrowLeft className="size-3.5" />
          Back to Feed
        </Link>
        <ThemeToggle />
      </div>

      <div className="surface-card w-full max-w-[430px] rounded-3xl p-6 shadow-xl shadow-slate-900/5 sm:p-8 dark:shadow-black/30">
        <AuthCardForm key={initialMode} initialMode={initialMode} />
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <AuthPageInner />
    </Suspense>
  );
}
