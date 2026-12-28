"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Mail, ShieldCheck, LogOut, CupSoda } from "lucide-react";

type Dashboard = {
  ok: boolean;
  member?: { member_id: string; full_name: string; email: string; mobile: string; fitness_goal?: string };
  workoutMemberships?: Record<string, unknown>[];
  nutritionSubscriptions?: Record<string, unknown>[];
  combos?: Record<string, unknown>[];
  payments?: Record<string, unknown>[];
  message?: string;
};

const inr = (n: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);

const str = (v: unknown) => (v == null ? "" : String(v));

export default function MemberPortalPage() {
  const [step, setStep] = useState<"email" | "otp" | "dashboard">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [requestingSub, setRequestingSub] = useState("");

  const loadDashboard = useCallback(async (token: string) => {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch("/api/member/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken: token }),
      });
      const data = (await res.json()) as Dashboard;
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Unable to load dashboard.");
        setSessionToken("");
        localStorage.removeItem("member_session");
        setStep("email");
        return;
      }
      setDashboard(data);
      setStep("dashboard");
    } catch {
      setError("Network error.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("member_session");
    if (saved) {
      setSessionToken(saved);
      loadDashboard(saved);
    }
  }, [loadDashboard]);

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter your registered email address.");
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/member/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json();
      setStep("otp");
      setInfo(data?.message || "If your email is registered for the portal, an OTP has been sent.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit OTP.");
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/member/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: otp.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Invalid or expired OTP.");
        return;
      }
      localStorage.setItem("member_session", data.sessionToken);
      setSessionToken(data.sessionToken);
      await loadDashboard(data.sessionToken);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("member_session");
    setSessionToken("");
    setDashboard(null);
    setStep("email");
    setOtp("");
  };

  const requestShake = async (subscriptionId: string) => {
    setRequestingSub(subscriptionId);
    setError("");
    try {
      const res = await fetch("/api/member/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken,
          memberAction: "shakeRequest",
          payload: { subscriptionId, quantity: 1, idempotencyKey: `req-${subscriptionId}-${Date.now()}` },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Unable to submit shake request.");
        return;
      }
      setInfo(data?.message || "Shake request submitted. Awaiting approval.");
    } catch {
      setError("Network error.");
    } finally {
      setRequestingSub("");
    }
  };

  return (
    <main className="min-h-screen bg-white px-4 py-10 text-black sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl font-black tracking-tight">Member Portal</h1>
        <p className="mt-1 text-sm text-zinc-500">Wani&apos;s Club – Level Up · TRAIN • GROW • THRIVE</p>

        {step === "email" && (
          <form onSubmit={requestOtp} className="mt-8 max-w-md space-y-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">Registered Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="you@example.com" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-[#FF6500]" disabled={isLoading} />
            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <button type="submit" disabled={isLoading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF6500] px-4 py-3 font-bold text-white disabled:opacity-60">
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}
              {isLoading ? "Sending..." : "Send OTP"}
            </button>
            <p className="text-xs text-zinc-500">The member portal must be enabled for your account by the studio. Contact us if you need access.</p>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={verifyOtp} className="mt-8 max-w-md space-y-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            <p className="text-sm text-zinc-600">Enter the 6-digit code sent to <span className="font-semibold text-black">{email}</span>.</p>
            <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="••••••" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-center text-lg tracking-[0.4em] outline-none focus:border-[#FF6500]" disabled={isLoading} />
            {info && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</div>}
            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <button type="submit" disabled={isLoading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF6500] px-4 py-3 font-bold text-white disabled:opacity-60">
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}
              {isLoading ? "Verifying..." : "Verify & Login"}
            </button>
            <button type="button" onClick={() => { setStep("email"); setError(""); setInfo(""); }} className="w-full text-xs text-zinc-500 underline">Change email</button>
          </form>
        )}

        {step === "dashboard" && dashboard && (
          <div className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-zinc-200 p-5">
              <div>
                <p className="text-lg font-extrabold">{dashboard.member?.full_name || "Member"}</p>
                <p className="text-sm text-zinc-500">{dashboard.member?.member_id} · {dashboard.member?.email}</p>
              </div>
              <button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
                <LogOut size={16} /> Logout
              </button>
            </div>

            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            {info && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</div>}

            <DashboardSection title="My Workout Memberships">
              {(dashboard.workoutMemberships || []).length === 0 ? (
                <Empty text="No workout memberships yet." />
              ) : (
                (dashboard.workoutMemberships || []).map((m) => (
                  <Card key={str(m.membership_id)}>
                    <p className="font-bold">{str(m.package_id)}</p>
                    <p className="text-sm text-zinc-600">Start {str(m.start_date)} · Expiry {str(m.expiry_date)}</p>
                    <p className="text-sm text-zinc-600">Status: {str(m.membership_status)} · Payment: {str(m.payment_status)}</p>
                    <p className="text-sm font-semibold text-[#FF6500]">{inr(m.final_fee)}</p>
                  </Card>
                ))
              )}
            </DashboardSection>

            <DashboardSection title="My Nutrition Subscriptions">
              {(dashboard.nutritionSubscriptions || []).length === 0 ? (
                <Empty text="No shake subscriptions yet." />
              ) : (
                (dashboard.nutritionSubscriptions || []).map((s) => {
                  const total = Number(s.total_shakes || 0);
                  const consumed = Number(s.consumed_shakes || 0);
                  const remaining = Number(s.remaining_shakes || 0);
                  const pct = total > 0 ? Math.round((consumed / total) * 100) : 0;
                  const canRequest = String(s.payment_status) === "Paid" && String(s.subscription_status) !== "Expired" && remaining > 0;
                  return (
                    <Card key={str(s.subscription_id)}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold">{str(s.card_number)}</p>
                          <p className="text-sm text-zinc-600">{str(s.package_id)} · {str(s.start_date)} to {str(s.expiry_date)}</p>
                        </div>
                        <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold">{str(s.subscription_status)}</span>
                      </div>
                      <div className="mt-3">
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200">
                          <div className="h-full rounded-full bg-[#FF6500]" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-2 text-sm text-zinc-700">Purchased {total} · Consumed {consumed} · Remaining {remaining} ({pct}%)</p>
                      </div>
                      <button
                        onClick={() => requestShake(str(s.subscription_id))}
                        disabled={!canRequest || requestingSub === str(s.subscription_id)}
                        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#FF6500] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {requestingSub === str(s.subscription_id) ? <Loader2 size={16} className="animate-spin" /> : <CupSoda size={16} />}
                        Request Today&apos;s Shake
                      </button>
                    </Card>
                  );
                })
              )}
            </DashboardSection>

            <DashboardSection title="My Combo Memberships">
              {(dashboard.combos || []).length === 0 ? (
                <Empty text="No combo purchases yet." />
              ) : (
                (dashboard.combos || []).map((c) => (
                  <Card key={str(c.combo_id)}>
                    <p className="font-bold">{str(c.combo_id)} · {str(c.package_id)}</p>
                    <p className="text-sm text-zinc-600">Total paid {inr(c.final_combo_amount)}</p>
                  </Card>
                ))
              )}
            </DashboardSection>

            <DashboardSection title="My Payments">
              {(dashboard.payments || []).length === 0 ? (
                <Empty text="No payments recorded yet." />
              ) : (
                (dashboard.payments || []).map((p) => (
                  <Card key={str(p.payment_id)}>
                    <p className="font-bold">{str(p.payment_id)} · {inr(p.amount_paid)}</p>
                    <p className="text-sm text-zinc-600">{str(p.payment_date)} · {str(p.payment_method)} · {str(p.payment_status)}</p>
                  </Card>
                ))
              )}
            </DashboardSection>
          </div>
        )}
      </div>
    </main>
  );
}

function DashboardSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-zinc-200 p-5">
      <h2 className="mb-3 text-xl font-extrabold">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">{children}</div>;
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-zinc-500">{text}</p>;
}
