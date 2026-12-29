"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { defaultPackages } from "@/lib/defaultPackages";

type Pkg = {
  package_id: string;
  package_name: string;
  package_type: string;
  duration_value: number | string;
  duration_unit: string;
  total_shakes: number | string;
  shake_validity: number | string;
  regular_price: number | string;
  final_price: number | string;
  workout_amount: number | string;
  nutrition_amount: number | string;
  discount: number | string;
  featured: string | boolean;
  active?: string | boolean;
};

type PurchaseType = "workout" | "nutrition" | "combo";

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);

function durationLabel(p: Pkg) {
  const v = Number(p.duration_value) || 0;
  const u = String(p.duration_unit || "day");
  if (u === "day") return `${v} day${v === 1 ? "" : "s"}`;
  if (v === 1) return "1 month";
  if (v === 6) return "6 months";
  if (v === 3) return "3 months";
  return `${v} ${u}s`;
}

function effectiveMonthly(p: Pkg) {
  const months = String(p.duration_unit) === "month" ? Number(p.duration_value) || 1 : 1;
  return Number(p.final_price || 0) / months;
}

function filterPackages(all: Pkg[], types: string[]) {
  return all
    .filter((p) => types.includes(String(p.package_type)) && String(p.active) !== "false")
    .sort((a, b) => Number(a.final_price) - Number(b.final_price));
}

const CACHE_KEY = "levelup_packages_v1";

function readCache(): Pkg[] {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { packages?: Pkg[] };
    return Array.isArray(parsed?.packages) ? parsed.packages : [];
  } catch {
    return [];
  }
}

function writeCache(packages: Pkg[]) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), packages }));
  } catch {
    // ignore storage errors
  }
}

export default function PlanPurchase({
  types,
  purchaseType,
  highlightId,
  ctaLabel = "Select Plan",
  variant = "light",
  initialPackages,
}: {
  types: string[];
  purchaseType: PurchaseType;
  highlightId?: string;
  ctaLabel?: string;
  variant?: "light" | "dark";
  initialPackages?: Pkg[] | Record<string, unknown>[];
}) {
  const typesKey = types.join(",");
  const typesList = useMemo(() => typesKey.split(",").filter(Boolean), [typesKey]);
  const seed = (initialPackages as Pkg[] | undefined);
  const [packages, setPackages] = useState<Pkg[]>(() =>
    seed && seed.length > 0 ? filterPackages(seed, types) : []
  );
  const [loading, setLoading] = useState(!(seed && seed.length > 0));
  const [selected, setSelected] = useState<Pkg | null>(null);

  useEffect(() => {
    if (seed && seed.length > 0) {
      setPackages(filterPackages(seed, typesList));
      setLoading(false);
      return;
    }

    let active = true;
    const cached = readCache();
    if (cached.length > 0) {
      const filteredCached = filterPackages(cached, typesList);
      if (filteredCached.length > 0) {
        setPackages(filteredCached);
        setLoading(false);
      }
    }

    fetch("/api/public/packages")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const all: Pkg[] = Array.isArray(data.packages) ? data.packages : [];
        if (all.length > 0) {
          writeCache(all);
          const filtered = filterPackages(all, typesList);
          setPackages(filtered.length > 0 ? filtered : filterPackages(defaultPackages as unknown as Pkg[], typesList));
        } else {
          setPackages(filterPackages(defaultPackages as unknown as Pkg[], typesList));
        }
      })
      .catch(() => {
        if (!active) return;
        setPackages(filterPackages(defaultPackages as unknown as Pkg[], typesList));
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [typesKey, typesList, seed]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center gap-2 py-12 ${variant === "dark" ? "text-zinc-400" : "text-zinc-500"}`}>
        <Loader2 className="animate-spin" size={18} /> Loading plans...
      </div>
    );
  }

  if (packages.length === 0) {
    return (
      <div className={`rounded-2xl border p-8 text-center ${variant === "dark" ? "border-zinc-800 bg-zinc-900/40 text-zinc-400" : "border-zinc-200 bg-zinc-50 text-zinc-600"}`}>
        Plans are being updated. Please check back shortly or contact us on WhatsApp.
      </div>
    );
  }

  const dark = variant === "dark";

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {packages.map((p) => {
          const featured = String(p.featured) === "true" || p.featured === true || p.package_id === highlightId;
          const discount = Number(p.discount || 0);
          return (
            <div
              key={p.package_id}
              className={`flex flex-col rounded-3xl border p-6 transition ${
                featured
                  ? dark
                    ? "border-[#ff7d00] bg-zinc-900 shadow-[0_0_24px_rgba(255,125,0,0.22)]"
                    : "border-[#FF6500] bg-white shadow-[0_10px_40px_rgba(255,101,0,0.18)]"
                  : dark
                    ? "border-zinc-800 bg-zinc-900/30 hover:border-[#ff7d00]/60"
                    : "border-zinc-200 bg-white shadow-sm hover:shadow-md"
              }`}
            >
              {featured && (
                <span className="mb-3 inline-flex w-fit items-center gap-1 rounded-full bg-brand-orange px-3 py-1 text-xs font-bold uppercase tracking-wide text-black">
                  <Sparkles size={12} /> Best Value
                </span>
              )}
              <h3 className={`text-lg font-extrabold ${dark ? "text-white" : "text-black"}`}>{p.package_name}</h3>
              <p className={`mt-1 text-sm ${dark ? "text-zinc-400" : "text-zinc-500"}`}>{durationLabel(p)}</p>

              <div className="mt-4 flex items-end gap-2">
                <span className={`text-4xl font-black tracking-tight ${dark ? "text-brand-orange" : "text-black"}`}>{inr(Number(p.final_price))}</span>
                {Number(p.regular_price) > Number(p.final_price) && (
                  <span className={`pb-1 text-sm line-through ${dark ? "text-zinc-500" : "text-zinc-400"}`}>{inr(Number(p.regular_price))}</span>
                )}
              </div>

              {String(p.duration_unit) === "month" && (
                <p className={`mt-1 text-sm font-semibold ${dark ? "text-brand-orange" : "text-[#FF6500]"}`}>
                  Effective {inr(effectiveMonthly(p))}/month
                </p>
              )}

              <ul className={`mt-4 space-y-2 text-sm ${dark ? "text-zinc-300" : "text-zinc-700"}`}>
                {Number(p.total_shakes) > 0 && (
                  <li className="flex items-center gap-2">
                    <Check size={16} className="text-brand-orange" /> {Number(p.total_shakes)} shakes included
                  </li>
                )}
                {Number(p.shake_validity) > 0 && (
                  <li className="flex items-center gap-2">
                    <Check size={16} className="text-brand-orange" /> Valid for {Number(p.shake_validity)} days
                  </li>
                )}
                {discount > 0 && (
                  <li className="flex items-center gap-2">
                    <Check size={16} className="text-brand-orange" /> You save {inr(discount)}
                  </li>
                )}
                {purchaseType === "workout" && (
                  <li className="flex items-center gap-2">
                    <Check size={16} className="text-brand-orange" /> Advance payment · period-based membership
                  </li>
                )}
              </ul>

              <button
                onClick={() => setSelected(p)}
                className={`mt-6 w-full rounded-xl px-4 py-3 text-sm font-bold transition ${
                  featured
                    ? "bg-brand-orange text-black hover:brightness-110"
                    : dark
                      ? "bg-zinc-800 text-white hover:bg-zinc-700"
                      : "bg-black text-white hover:bg-zinc-800"
                }`}
              >
                {ctaLabel}
              </button>
            </div>
          );
        })}
      </div>

      {selected && (
        <CheckoutModal plan={selected} purchaseType={purchaseType} onClose={() => setSelected(null)} />
      )}
    </>
  );
}

function CheckoutModal({
  plan,
  purchaseType,
  onClose,
}: {
  plan: Pkg;
  purchaseType: PurchaseType;
  onClose: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("General Fitness");
  const [startDate, setStartDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const idemKey = useMemo(() => `web-${plan.package_id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, [plan.package_id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) return setError("Please enter your full name.");
    if (!/^\d{10}$/.test(mobile.replace(/\D/g, ""))) return setError("Please enter a valid 10-digit mobile number.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Please enter a valid email address.");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/public/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: purchaseType,
          packageId: plan.package_id,
          startDate: startDate || undefined,
          idempotencyKey: idemKey,
          member: { fullName: fullName.trim(), mobile, email: email.trim().toLowerCase(), fitnessGoal: goal },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Unable to complete registration.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-extrabold text-black">{result ? "Registration Created" : "Join Now"}</h3>
            <p className="text-sm text-zinc-500">{plan.package_name} · {inr(Number(plan.final_price))}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {result ? (
          <div className="mt-5 space-y-3 text-sm">
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
              Your request is recorded. Our team will confirm your payment and activate your membership/subscription.
            </p>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-zinc-700">
              {"memberId" in result && <p><span className="font-semibold">Member ID:</span> {String(result.memberId)}</p>}
              {"invoiceNumber" in result && <p><span className="font-semibold">Invoice:</span> {String(result.invoiceNumber)}</p>}
              {"cardNumber" in result && <p><span className="font-semibold">Shake Card:</span> {String(result.cardNumber)}</p>}
              {"expiryDate" in result && <p><span className="font-semibold">Valid until:</span> {String(result.expiryDate)}</p>}
              {"workoutExpiryDate" in result && <p><span className="font-semibold">Workout valid until:</span> {String(result.workoutExpiryDate)}</p>}
              {"nutritionExpiryDate" in result && <p><span className="font-semibold">Shakes valid until:</span> {String(result.nutritionExpiryDate)}</p>}
            </div>
            <button onClick={onClose} className="w-full rounded-xl bg-black px-4 py-3 font-bold text-white">Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-3">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm text-black outline-none focus:border-[#FF6500]" />
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="numeric" placeholder="Mobile number (10 digits)" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm text-black outline-none focus:border-[#FF6500]" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email address" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm text-black outline-none focus:border-[#FF6500]" />
            <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm text-black outline-none focus:border-[#FF6500]">
              <option>Weight Loss</option>
              <option>Weight Gain</option>
              <option>Weight Maintenance</option>
              <option>General Fitness</option>
              <option>Strength &amp; Conditioning</option>
            </select>
            <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Start date (optional)
              <input value={startDate} onChange={(e) => setStartDate(e.target.value)} type="date" className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm font-normal text-black outline-none focus:border-[#FF6500]" />
            </label>
            {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF6500] px-4 py-3 font-bold text-white transition hover:bg-[#e55b00] disabled:opacity-60">
              {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : null}
              {isSubmitting ? "Submitting..." : "Submit Registration"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
