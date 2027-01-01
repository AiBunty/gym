"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, ShieldCheck, ArrowLeft } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    if (!token) return;
    fetch("/api/admin/auth/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) router.push("/admin");
        else localStorage.removeItem("admin_token");
      })
      .catch(() => localStorage.removeItem("admin_token"));
  }, [router]);

  const requestOtp = async (e?: React.FormEvent, resend = false) => {
    e?.preventDefault();
    setError("");
    if (resend) setIsResending(true);
    else setIsLoading(true);
    setInfo("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid admin email address.");
      if (resend) setIsResending(false);
      else setIsLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/admin/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const result = await response.json();

      if (!response.ok || !result?.ok) {
        setError(result?.message || "Unable to send OTP. Please try again.");
        return;
      }

      setStep("otp");
      setOtp("");
      setInfo(result?.message || "OTP sent to your email. It expires in 5 minutes.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      if (resend) setIsResending(false);
      else setIsLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    const code = otp.trim();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit OTP sent to your email.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: code }),
      });
      const result = await response.json();

      if (!response.ok || !result?.ok) {
        setError(result?.message || "Invalid or expired OTP.");
        return;
      }

      localStorage.setItem("admin_token", result.token);
      router.push("/admin");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">GYM Admin</h1>
          <p className="text-sm text-zinc-400">
            {step === "email" ? "Secure OTP Login" : "Enter your one-time password"}
          </p>
        </div>

        {step === "email" ? (
          <form
            onSubmit={(e) => requestOtp(e)}
            className={`space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 ${
              isLoading ? "animate-pulse ring-2 ring-brand-orange/20" : ""
            }`}
          >
            <div>
              <label className="mb-2 block text-xs uppercase tracking-[0.08em] text-zinc-400">
                Admin Email
              </label>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none transition focus:border-brand-orange"
                disabled={isLoading}
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-500 bg-red-500/20 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 font-bold text-black transition hover:brightness-110 disabled:opacity-50"
            >
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}
              {isLoading ? "Sending OTP..." : "Send OTP"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={verifyOtp}
            className={`space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 ${
              isLoading ? "animate-pulse ring-2 ring-brand-orange/20" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError("");
                setInfo("");
              }}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 transition hover:text-white"
            >
              <ArrowLeft size={14} /> Change email
            </button>

            <p className="text-sm text-zinc-300">
              We sent a 6-digit code to <span className="font-semibold text-white">{email}</span>
            </p>

            <div>
              <label className="mb-2 block text-xs uppercase tracking-[0.08em] text-zinc-400">
                One-Time Password
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                className="w-full rounded-lg border border-zinc-700 bg-black px-3 py-2.5 text-center text-lg tracking-[0.4em] text-white outline-none transition focus:border-brand-orange"
                disabled={isLoading}
              />
            </div>

            {info && !error && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
                {info}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-500 bg-red-500/20 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 font-bold text-black transition hover:brightness-110 disabled:opacity-50"
            >
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}
              {isLoading ? "Verifying..." : "Verify & Login"}
            </button>

            <button
              type="button"
              onClick={() => requestOtp(undefined, true)}
              disabled={isResending || isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              {isResending ? <Loader2 size={14} className="animate-spin" /> : null}
              {isResending ? "Resending..." : "Resend OTP"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
