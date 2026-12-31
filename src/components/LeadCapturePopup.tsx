"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2, X } from "lucide-react";
import CheckSpamNote from "@/components/CheckSpamNote";

const SEEN_KEY = "leadCapturePopupSeenAt";
const COOLDOWN_MS = 12 * 60 * 60 * 1000;

export default function LeadCapturePopup() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("Weight Loss");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState("919158243377");
  const [waLink, setWaLink] = useState("");

  useEffect(() => {
    fetch("/api/cms")
      .then((r) => r.json())
      .then((d) => {
        const num = String(d?.data?.whatsappNumber || "").replace(/\D/g, "");
        if (num.length >= 10) setWhatsappNumber(num);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pathname) return;
    // Only show the on-entry lead popup on the homepage; shared form pages stay popup-free.
    if (pathname !== "/") return;

    try {
      const seen = Number(window.localStorage.getItem(SEEN_KEY) || 0);
      if (Number.isFinite(seen) && seen > 0 && Date.now() - seen < COOLDOWN_MS) return;
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      setOpen(true);
      try {
        window.localStorage.setItem(SEEN_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const close = () => {
    setOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) return setError("Please enter your name.");
    if (!mobile.trim() && !email.trim()) return setError("Please enter a mobile number or email.");
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullName.trim(), mobile: mobile.trim(), email: email.trim(), goal, message: message.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Unable to submit enquiry.");
        return;
      }
      const msg = encodeURIComponent(
        `Hi Coach Sayali! 🔥\n\nNew *Enquiry* from Wani's Club Level Up.\n\n*Name:* ${fullName.trim()}\n*Mobile:* ${mobile.trim() || "Not provided"}\n*Email:* ${email.trim() || "Not provided"}\n*Fitness Goal:* ${goal}\n*Message:* ${message.trim() || "None"}\n\nPlease follow up.`
      );
      const link = `https://wa.me/${whatsappNumber}?text=${msg}`;
      setWaLink(link);
      window.open(link, "_blank");
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[91] flex items-center justify-center bg-black/65 px-4 py-6 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-brand-orange/35 bg-zinc-950 p-6 shadow-[0_0_36px_rgba(255,125,0,0.2)]">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-brand-orange">Quick Enquiry</p>
            <h3 className="mt-1 font-display text-2xl uppercase tracking-wide text-white">Get a Free Callback</h3>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700">
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="py-4 text-center">
            <p className="text-4xl">✅</p>
            <p className="mt-3 text-lg font-semibold text-white">Thank you! We&apos;ll contact you shortly.</p>
            <p className="mt-2 text-sm text-zinc-400">You can also send your enquiry details to us on WhatsApp.</p>
            <CheckSpamNote />
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 font-bold text-black transition hover:brightness-110"
              >
                Send on WhatsApp
              </a>
            ) : null}
            <button onClick={close} className="mt-3 w-full rounded-xl bg-zinc-800 px-4 py-3 font-semibold text-zinc-200">Close</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" disabled={isSubmitting} />
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="numeric" placeholder="Mobile number" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" disabled={isSubmitting} />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" disabled={isSubmitting} />
            </div>
            <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" disabled={isSubmitting}>
              <option>Weight Loss</option>
              <option>Weight Gain</option>
              <option>Weight Maintenance</option>
              <option>General Fitness</option>
              <option>Strength &amp; Conditioning</option>
            </select>
            <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message (optional)" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" disabled={isSubmitting} />
            {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}
            <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black transition hover:brightness-110 disabled:opacity-60">
              {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : null}
              {isSubmitting ? "Sending..." : "Request Callback"}
            </button>
            <p className="text-center text-xs text-zinc-500">
              Prefer the full form? <a href="/enquiry" className="text-brand-orange underline">Open Enquiry Form</a>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
