"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, Copy, ExternalLink } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CheckSpamNote from "@/components/CheckSpamNote";

type EventRecord = {
  event_id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string;
  event_time: string;
  venue: string;
  price: number | string;
  upi_id: string;
  upi_payee_name: string;
  upi_note: string;
  capacity: number | string;
  active: string;
};

type RegResult = {
  ok: boolean;
  registrationId?: string;
  amount?: number;
  status?: string;
  duplicate?: boolean;
  message?: string;
};

export default function PublicEventPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || "");
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ fullName: "", mobile: "", email: "", quantity: "1", paymentReference: "", paymentNote: "" });
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<RegResult | null>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/public/events/${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.event) setEvent(d.event as EventRecord);
        else setLoadError(d?.message || "Event not found.");
      })
      .catch(() => setLoadError("Unable to load event."))
      .finally(() => setLoading(false));
  }, [slug]);

  const qty = Math.max(1, Number(form.quantity || 1));
  const amount = event ? Number(event.price || 0) * qty : 0;

  const upiUri = useMemo(() => {
    if (!event) return "";
    const paramsObj = new URLSearchParams({
      pa: String(event.upi_id || ""),
      pn: String(event.upi_payee_name || ""),
      am: String(amount || event.price || 0),
      cu: "INR",
      tn: String(event.upi_note || event.title || ""),
    });
    return `upi://pay?${paramsObj.toString()}`;
  }, [event, amount]);

  const copyUpi = async () => {
    if (!event?.upi_id) return;
    try {
      await navigator.clipboard.writeText(event.upi_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!form.fullName.trim()) return setSubmitError("Please enter your full name.");
    if (!form.mobile.trim()) return setSubmitError("Please enter your mobile number.");
    if (!form.paymentReference.trim()) return setSubmitError("Please enter the UPI transaction / UTR reference after paying.");
    setSubmitting(true);
    try {
      const res = await fetch("/api/events/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          fullName: form.fullName.trim(),
          mobile: form.mobile.trim(),
          email: form.email.trim(),
          quantity: qty,
          paymentReference: form.paymentReference.trim(),
          paymentNote: form.paymentNote.trim(),
        }),
      });
      const data = (await res.json()) as RegResult;
      if (!res.ok || !data?.ok) {
        setSubmitError(data?.message || "Unable to register.");
        return;
      }
      setResult(data);
    } catch {
      setSubmitError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const field = "w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange";
  const label = "mb-1 block text-sm font-medium text-zinc-300";

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%)]" />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-zinc-400"><Loader2 className="animate-spin" /> Loading event...</div>
        ) : loadError || !event ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 text-center">
            <p className="text-xl font-bold text-white">Event unavailable</p>
            <p className="mt-2 text-sm text-zinc-400">{loadError || "This event could not be found."}</p>
          </div>
        ) : result?.ok ? (
          <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center sm:p-8">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-3 text-2xl font-bold text-white">{result.duplicate ? "Already Registered" : "Registration Submitted!"}</h2>
            <p className="mt-2 text-sm text-zinc-300">
              Registration ID: <span className="font-mono font-bold text-brand-orange">{result.registrationId}</span>
            </p>
            {result.amount ? <p className="mt-1 text-sm text-zinc-300">Amount: ₹{Number(result.amount).toLocaleString("en-IN")}</p> : null}
            <p className="mt-3 text-sm text-zinc-300">
              {result.duplicate
                ? `You already have a registration with status: ${result.status || "PENDING"}.`
                : "Your payment is pending admin approval. You will receive a confirmation once approved."}
            </p>
            <CheckSpamNote />
          </div>
        ) : (
          <>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Event</p>
            <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">{event.title}</h1>
            <div className="mt-4 flex flex-wrap gap-2 text-sm text-zinc-300">
              <span className="rounded-full border border-zinc-700 px-3 py-1">📅 {event.event_date} {event.event_time}</span>
              <span className="rounded-full border border-zinc-700 px-3 py-1">📍 {event.venue}</span>
              <span className="rounded-full border border-brand-orange/50 bg-brand-orange/10 px-3 py-1 text-brand-orange">🎟️ ₹{Number(event.price || 0).toLocaleString("en-IN")} / person</span>
            </div>
            <p className="mt-4 text-zinc-400 whitespace-pre-line">{event.description}</p>

            <section className="mt-8 rounded-3xl border border-brand-orange/40 bg-zinc-900/60 p-5 sm:p-6">
              <h2 className="text-xl font-bold text-white">Pay via UPI</h2>
              <p className="mt-1 text-sm text-zinc-300">Amount to pay: <span className="font-bold text-brand-orange">₹{amount.toLocaleString("en-IN")}</span> ({qty} ticket{qty > 1 ? "s" : ""})</p>
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="rounded-2xl bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/qr?text=${encodeURIComponent(upiUri)}&size=300`} alt="UPI payment QR" className="h-48 w-48" />
                </div>
                <div className="flex-1 space-y-3">
                  <div className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm">
                    <p className="text-xs text-zinc-400">UPI ID</p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">{event.upi_id}</span>
                      <button type="button" onClick={copyUpi} className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-white">
                        <Copy size={12} /> {copied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">Payee: {event.upi_payee_name}</p>
                  </div>
                  <a href={upiUri} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-bold text-black hover:brightness-110">
                    <ExternalLink size={16} /> Pay with UPI App
                  </a>
                  <p className="text-xs text-zinc-400">On mobile this opens GPay / PhonePe / Paytm. On desktop scan the QR with your phone. Pay first, then enter the UTR below.</p>
                </div>
              </div>
            </section>

            <form onSubmit={submit} className="mt-6 space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 sm:p-6">
              <h2 className="text-xl font-bold text-white">Register &amp; Submit Payment Reference</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className={label}>Full Name *</label><input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Your full name" className={field} /></div>
                <div><label className={label}>Mobile Number *</label><input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} inputMode="numeric" placeholder="10-digit mobile number" className={field} /></div>
                <div><label className={label}>Email Address</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className={field} /></div>
                <div><label className={label}>Number of Tickets</label><input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className={field} /></div>
                <div className="sm:col-span-2"><label className={label}>UPI Transaction / UTR Reference *</label><input required value={form.paymentReference} onChange={(e) => setForm({ ...form, paymentReference: e.target.value })} placeholder="Enter UTR / transaction ID from your UPI app" className={field} /></div>
                <div className="sm:col-span-2"><label className={label}>Note (optional)</label><input value={form.paymentNote} onChange={(e) => setForm({ ...form, paymentNote: e.target.value })} placeholder="Any note for the team" className={field} /></div>
              </div>
              {submitError ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{submitError}</div> : null}
              <button type="submit" disabled={submitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black hover:brightness-110 disabled:opacity-60">
                {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
                {submitting ? "Submitting..." : "Submit Registration"}
              </button>
            </form>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
