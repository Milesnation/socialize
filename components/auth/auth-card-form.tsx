"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/layout/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { clearBootstrapCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

export type AuthMode = "sign-in" | "sign-up" | "forgot-password";

interface AuthCardFormProps {
  initialMode?: AuthMode;
  reason?: string;
  onSuccess?: () => void;
  compact?: boolean;
}

export function AuthCardForm({
  initialMode = "sign-in",
  reason,
  onSuccess,
  compact = false,
}: AuthCardFormProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otpPurpose, setOtpPurpose] = useState<
    "email-verification" | "forget-password"
  >("email-verification");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [pending, setPending] = useState(false);
  const [googlePopupOpen, setGooglePopupOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isSignUp = mode === "sign-up";
  const isForgot = mode === "forgot-password";

  const cleanupPopupWatcher = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    popupRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupPopupWatcher();
    };
  }, []);

  const finishAuthSuccess = (message: string) => {
    cleanupPopupWatcher();
    clearBootstrapCache();
    setGooglePopupOpen(false);
    setPending(false);
    toast.success(message);
    onSuccess?.();
    window.location.href = "/";
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg("Please enter your email address.");
      return;
    }

    setPending(true);
    try {
      if (isForgot) {
        const otpApi = (
          authClient as unknown as {
            emailOtp?: {
              sendVerificationOtp: (args: {
                email: string;
                type: "forget-password" | "sign-in" | "email-verification";
              }) => Promise<{ error?: { message?: string } }>;
            };
          }
        ).emailOtp;
        if (otpApi) {
          const res = await otpApi.sendVerificationOtp({
            email: cleanEmail,
            type: "forget-password",
          });
          if (res?.error) {
            setErrorMsg(res.error.message || "Could not send reset code.");
            return;
          }
        }
        toast.success(`Verification code sent to ${cleanEmail}`);
        setOtpPurpose("forget-password");
        setOtpDigits(["", "", "", "", "", ""]);
        setStep("otp");
        return;
      }

      if (password.length < 8) {
        setErrorMsg("Password must be at least 8 characters.");
        return;
      }

      if (isSignUp) {
        const res = await authClient.signUp.email({
          email: cleanEmail,
          password,
          name: name.trim() || cleanEmail.split("@")[0] || "Socialize Member",
        });
        if (res.error) {
          const msg = res.error.message || "Could not create account.";
          setErrorMsg(msg);
          toast.error(msg);
          return;
        }

        const sessionRes = await authClient.getSession();
        if (sessionRes.data?.user) {
          finishAuthSuccess("Account created! Welcome to Socialize.");
          return;
        }

        toast.success(`Enter the 6-digit verification code sent to ${cleanEmail}`);
        setOtpPurpose("email-verification");
        setOtpDigits(["", "", "", "", "", ""]);
        setStep("otp");
        return;
      }

      const res = await authClient.signIn.email({
        email: cleanEmail,
        password,
      });
      if (res.error) {
        const msg = res.error.message || "Invalid email or password.";
        if (msg.toLowerCase().includes("verif")) {
          toast.info(
            `Enter the 6-digit verification code sent to ${cleanEmail}`
          );
          setOtpPurpose("email-verification");
          setOtpDigits(["", "", "", "", "", ""]);
          setStep("otp");
          return;
        }
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      finishAuthSuccess("Welcome back to Socialize!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);

    if (clean && index < 5) {
      document.getElementById(`otp-digit-${index + 1}`)?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const digits = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!digits) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < digits.length; i++) {
      next[i] = digits[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(5, digits.length);
    document.getElementById(`otp-digit-${focusIdx}`)?.focus();
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = otpDigits.join("");
    if (code.length < 6) {
      setErrorMsg("Please enter the complete 6-digit verification code.");
      return;
    }

    if (otpPurpose === "forget-password" && newPassword.length < 8) {
      setErrorMsg("New password must be at least 8 characters.");
      return;
    }

    setPending(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const otpApi = authClient as unknown as {
        emailOtp?: {
          verifyEmail: (args: {
            email: string;
            otp: string;
          }) => Promise<{ error?: { message?: string } }>;
          resetPassword: (args: {
            email: string;
            otp: string;
            password: string;
          }) => Promise<{ error?: { message?: string } }>;
        };
      };

      if (otpPurpose === "forget-password") {
        if (!otpApi.emailOtp?.resetPassword) {
          setErrorMsg("Password reset via code is not enabled.");
          return;
        }
        const res = await otpApi.emailOtp.resetPassword({
          email: cleanEmail,
          otp: code,
          password: newPassword,
        });
        if (res?.error) {
          setErrorMsg(res.error.message || "Invalid or expired reset code.");
          return;
        }
        const signInRes = await authClient.signIn.email({
          email: cleanEmail,
          password: newPassword,
        });
        if (!signInRes.error) {
          finishAuthSuccess("Password updated! Welcome back to Socialize.");
          return;
        }
        toast.success("Password updated! Please sign in with your new password.");
        setMode("sign-in");
        setPassword("");
        setNewPassword("");
        setStep("credentials");
        return;
      }

      if (otpApi.emailOtp?.verifyEmail) {
        const res = await otpApi.emailOtp.verifyEmail({
          email: cleanEmail,
          otp: code,
        });
        if (res?.error) {
          setErrorMsg(res.error.message || "Invalid or expired verification code.");
          return;
        }

        // auto_sign_in_after_verification is enabled; fall back to signIn.email if needed
        const sessionRes = await authClient.getSession();
        if (sessionRes.data?.user) {
          finishAuthSuccess("Email verified! Welcome to Socialize.");
          return;
        }

        if (password.length >= 8) {
          const signInRes = await authClient.signIn.email({
            email: cleanEmail,
            password,
          });
          if (!signInRes.error) {
            finishAuthSuccess("Email verified! Welcome to Socialize.");
            return;
          }
          setErrorMsg(
            signInRes.error.message ||
              "Email verified, but automatic sign-in failed. Please sign in below."
          );
          setMode("sign-in");
          setStep("credentials");
          return;
        }

        toast.success("Email verified! Please sign in to continue.");
        setMode("sign-in");
        setStep("credentials");
        return;
      }

      setErrorMsg("OTP verification is not enabled on this auth branch.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setPending(false);
    }
  };

  const handleGoogleContinue = async () => {
    setErrorMsg(null);
    setPending(true);
    clearBootstrapCache();

    // Pre-open centered popup synchronously on user click so browsers don't block it
    const width = 460;
    const height = 620;
    const left = Math.max(
      0,
      Math.round(window.screenX + (window.outerWidth - width) / 2)
    );
    const top = Math.max(
      0,
      Math.round(window.screenY + (window.outerHeight - height) / 2)
    );
    const popup = window.open(
      "about:blank",
      "socialize-google-signin",
      `popup=yes,width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`
    );

    if (!popup) {
      // Fallback to standard redirect if browser blocks popups (e.g., standalone PWA WebView)
      let redirected = false;
      try {
        const res = await authClient.signIn.social({
          provider: "google",
          callbackURL: "/",
        });
        if (res?.error) {
          setErrorMsg(res.error.message || "Google sign-in failed.");
          toast.error(res.error.message || "Google sign-in failed.");
        } else {
          redirected = true;
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Google sign-in failed.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        if (!redirected) setPending(false);
      }
      return;
    }

    popupRef.current = popup;
    setGooglePopupOpen(true);

    try {
      const socialSignIn = authClient.signIn.social as (args: {
        provider: "google";
        callbackURL: string;
        disableRedirect?: boolean;
      }) => Promise<{
        data?: { url?: string };
        error?: { message?: string };
      }>;

      const callbackUrl = `${window.location.origin}/auth/popup-callback`;
      const res = await socialSignIn({
        provider: "google",
        callbackURL: callbackUrl,
        disableRedirect: true,
      });

      if (res?.error || !res?.data?.url) {
        popup.close();
        cleanupPopupWatcher();
        setGooglePopupOpen(false);
        const msg = res?.error?.message || "Could not start Google sign-in.";
        setErrorMsg(msg);
        toast.error(msg);
        setPending(false);
        return;
      }

      popup.location.href = res.data.url;

      const onAuthDone = () => {
        window.removeEventListener("message", handleMessage);
        channel?.close();
        finishAuthSuccess("Signed in with Google!");
      };

      const handleMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type === "socialize:google-auth-done") {
          onAuthDone();
        }
      };

      window.addEventListener("message", handleMessage);

      let channel: BroadcastChannel | null = null;
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("socialize-auth");
        channel.onmessage = (event) => {
          if (event.data?.type === "socialize:google-auth-done") {
            onAuthDone();
          }
        };
      }

      pollRef.current = setInterval(async () => {
        if (popup.closed) {
          cleanupPopupWatcher();
          window.removeEventListener("message", handleMessage);
          channel?.close();
          try {
            const session = await authClient.getSession();
            if (session.data?.user) {
              finishAuthSuccess("Signed in with Google!");
              return;
            }
          } catch {
            // ignore
          }
          setGooglePopupOpen(false);
          setPending(false);
        }
      }, 400);
    } catch (err) {
      popup.close();
      cleanupPopupWatcher();
      setGooglePopupOpen(false);
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      setErrorMsg(msg);
      toast.error(msg);
      setPending(false);
    }
  };

  const cancelGooglePopup = () => {
    try {
      popupRef.current?.close();
    } catch {
      // ignore
    }
    cleanupPopupWatcher();
    setGooglePopupOpen(false);
    setPending(false);
  };

  return (
    <div className={cn("flex flex-col", compact ? "gap-4" : "gap-5")}>
      {/* Branded Header */}
      <div className="flex flex-col items-center text-center">
        <BrandMark />
        <h2 className="mt-4 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
          {step === "otp"
            ? "Enter 6-digit code"
            : isForgot
            ? "Reset your password"
            : reason && mode === "sign-in"
            ? `Sign in to ${reason}`
            : isSignUp
            ? "Create your account"
            : "Welcome back"}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {step === "otp"
            ? `We sent a 6-digit verification code to ${email || "your email"}.`
            : isForgot
            ? "Enter your email and we'll send a verification code."
            : isSignUp
            ? "Join Socialize to share posts, 24h stories, and live chats."
            : "Continue with Google or your Socialize email & password."}
        </p>
      </div>

      {/* Sign In / Create Account Pill Switcher */}
      {step === "credentials" && !isForgot && (
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 rounded-full border border-border/80 bg-muted/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "sign-in"}
            onClick={() => {
              setMode("sign-in");
              setErrorMsg(null);
            }}
            className={cn(
              "rounded-full py-1.5 text-xs font-semibold transition-all",
              mode === "sign-in"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "sign-up"}
            onClick={() => {
              setMode("sign-up");
              setErrorMsg(null);
            }}
            className={cn(
              "rounded-full py-1.5 text-xs font-semibold transition-all",
              mode === "sign-up"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Create Account
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {/* Active Google Popup Waiting State */}
      {googlePopupOpen ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-primary/20 bg-accent/45 px-5 py-6 text-center">
          <div className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Loader2 className="size-5 animate-spin" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">
              Continue in the Google window
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Choose your Google account in the popup to finish signing in to Socialize.
            </p>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => popupRef.current?.focus()}
              className="rounded-full text-xs font-semibold"
            >
              <ExternalLink className="size-3.5" />
              Focus Window
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={cancelGooglePopup}
              className="rounded-full text-xs text-muted-foreground"
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : step === "credentials" ? (
        <div className="flex flex-col gap-3.5">
          {!isForgot && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => void handleGoogleContinue()}
                className="h-11 w-full rounded-xl border-border/90 bg-card font-semibold text-foreground shadow-2xs transition-colors hover:border-primary/40 hover:bg-accent/40"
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

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-xs text-muted-foreground">
                  or continue with email
                </span>
                <div className="flex-1 border-t border-border" />
              </div>
            </>
          )}

          <form onSubmit={handleCredentialsSubmit} className="flex flex-col gap-3">
            {isSignUp && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground">
                  Full Name
                </span>
                <Input
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maya Chen"
                  required
                  disabled={pending}
                  className="h-10 rounded-xl bg-muted/40 focus-visible:bg-card"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-foreground">
                Email Address
              </span>
              <Input
                name="email"
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                disabled={pending}
                className="h-10 rounded-xl bg-muted/40 focus-visible:bg-card"
              />
            </label>

            {!isForgot && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">
                    Password
                  </span>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot-password");
                        setErrorMsg(null);
                      }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <Input
                  name="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  required
                  minLength={8}
                  disabled={pending}
                  className="h-10 rounded-xl bg-muted/40 focus-visible:bg-card"
                />
              </label>
            )}

            <Button
              type="submit"
              disabled={pending}
              className="mt-1 h-11 w-full rounded-xl font-semibold shadow-sm shadow-primary/25"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Mail className="size-4" />
              )}
              {isForgot
                ? "Send Verification Code"
                : isSignUp
                ? "Create Account"
                : "Sign In"}
            </Button>
          </form>

          {isForgot && (
            <button
              type="button"
              onClick={() => {
                setMode("sign-in");
                setErrorMsg(null);
              }}
              className="text-center text-xs font-semibold text-primary hover:underline"
            >
              ← Back to Sign In
            </button>
          )}

          <div className="flex items-center justify-center gap-1.5 rounded-xl bg-accent/55 px-3 py-2 text-[11px] font-medium text-accent-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-primary" />
            <span>Protected by encrypted Socialize sessions</span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleOtpSubmit} className="flex flex-col gap-4">
          <div className="flex justify-between gap-2">
            {[0, 1, 2, 3, 4, 5].map((slot) => {
              const digit = otpDigits[slot] ?? "";
              return (
                <input
                  key={`otp-slot-${slot}`}
                  id={`otp-digit-${slot}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(slot, e.target.value)}
                  onPaste={handleOtpPaste}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !digit && slot > 0) {
                      document.getElementById(`otp-digit-${slot - 1}`)?.focus();
                    }
                  }}
                  aria-label={`Verification digit ${slot + 1}`}
                  className="h-12 w-full rounded-xl border border-border bg-muted/50 text-center font-mono text-lg font-bold text-foreground focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              );
            })}
          </div>

          {otpPurpose === "forget-password" && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-foreground">
                New Password
              </span>
              <Input
                name="new-password"
                autoComplete="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
                minLength={8}
                disabled={pending}
                className="h-10 rounded-xl bg-muted/40 focus-visible:bg-card"
              />
            </label>
          )}

          <Button
            type="submit"
            disabled={pending}
            className="h-11 w-full rounded-xl font-semibold shadow-sm shadow-primary/25"
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <KeyRound className="size-4" />
            )}
            {otpPurpose === "forget-password"
              ? "Reset Password"
              : "Verify & Continue"}
          </Button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setStep("credentials")}
              className="font-medium text-muted-foreground hover:text-foreground"
            >
              ← Change email
            </button>
            <button
              type="button"
              onClick={async () => {
                const otpApi = (
                  authClient as unknown as {
                    emailOtp?: {
                      sendVerificationOtp: (args: {
                        email: string;
                        type: "email-verification" | "forget-password" | "sign-in";
                      }) => Promise<{ error?: { message?: string } }>;
                    };
                  }
                ).emailOtp;
                if (otpApi) {
                  const res = await otpApi.sendVerificationOtp({
                    email: email.trim().toLowerCase(),
                    type: otpPurpose,
                  });
                  if (res?.error) {
                    toast.error(res.error.message || "Could not resend code.");
                  } else {
                    toast.info(`Resent 6-digit code to ${email}`);
                  }
                }
              }}
              className="font-semibold text-primary hover:underline"
            >
              Resend code
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
