"use client";

import { useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CheckSpamNote from "@/components/CheckSpamNote";

export default function EnquiryPage() {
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

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%)]" />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Enquiry</p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">Send an Enquiry</h1>
        <p className="mt-3 text-zinc-400">Share your details and our team will contact you about memberships, nutrition plans or personal training.</p>

        <div className="mt-8 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
          {done ? (
            <div className="py-6 text-center">
              <p className="text-4xl">✅</p>
              <p className="mt-3 text-lg font-semibold text-white">Thank you! Your enquiry has been received.</p>
              <p className="mt-2 text-sm text-zinc-400">Our team will contact you shortly. You can also send your details on WhatsApp.</p>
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
              <button
                onClick={() => {
                  setDone(false);
                  setWaLink("");
                  setFullName("");
                  setMobile("");
                  setEmail("");
                  setGoal("Weight Loss");
                  setMessage("");
                }}
                className="mt-3 rounded-xl bg-zinc-800 px-5 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                Send another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm text-zinc-400">Full Name</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" className="w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm text-zinc-400">Mobile Number</label>
                  <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="numeric" placeholder="Mobile number" className="w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange" />
                </div>
                <div>
                  <label className="mb-1 block text-sm text-zinc-400">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm text-zinc-400">Fitness Goal</label>
                <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange">
                  <option>Weight Loss</option>
                  <option>Weight Gain</option>
                  <option>Weight Maintenance</option>
                  <option>General Fitness</option>
                  <option>Strength &amp; Conditioning</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm text-zinc-400">Message</label>
                <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us what you're looking for..." className="w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange" />
              </div>
              {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}
              <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black transition hover:brightness-110 disabled:opacity-60">
                {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                {isSubmitting ? "Sending..." : "Submit Enquiry"}
              </button>
            </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
