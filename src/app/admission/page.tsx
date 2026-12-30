"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CheckSpamNote from "@/components/CheckSpamNote";

type Pkg = {
  package_id: string;
  package_name: string;
  package_type: string;
  duration_value: number | string;
  duration_unit: string;
  final_price: number | string;
  active?: string | boolean;
};

type Result = {
  ok: boolean;
  memberId?: string;
  admissionId?: string;
  emailSent?: boolean;
  whatsappSent?: boolean;
  subscription?: Record<string, unknown> | null;
  message?: string;
};

export default function AdmissionPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [batches, setBatches] = useState<string[]>([]);
  const [packageId, setPackageId] = useState("");
  const [planStartDate, setPlanStartDate] = useState(today);
  const [form, setForm] = useState({
    fullName: "",
    mobile: "",
    email: "",
    dob: "",
    gender: "",
    address: "",
    fitnessGoal: "General Fitness",
    joiningDate: today,
    batch: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactRelation: "",
    healthInfo: "",
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [agreedAt, setAgreedAt] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const previewUrlRef = useRef("");

  useEffect(() => {
    fetch("/api/public/packages")
      .then((r) => r.json())
      .then((d) => {
        const all: Pkg[] = Array.isArray(d.packages) ? d.packages : [];
        setPackages(all.filter((p) => ["studio_group", "online_group", "studio_personal", "online_personal"].includes(String(p.package_type)) && String(p.active) !== "false"));
      })
      .catch(() => {});
    fetch("/api/public/batch-timings")
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const onPhotoChange = (file: File | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = "";
    setPhotoFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
      setPhotoPreview(url);
    } else {
      setPhotoPreview("");
    }
  };

  const selectedPkg = useMemo(() => packages.find((p) => String(p.package_id) === packageId), [packages, packageId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.fullName.trim()) return setError("Please enter your full name.");
    if (!form.mobile.trim()) return setError("Please enter your mobile number.");
    if (!form.batch.trim()) return setError("Please select a batch timing.");
    if (!form.emergencyContactName.trim() || !form.emergencyContactPhone.trim()) return setError("Emergency contact name and phone are required.");
    if (!photoFile) return setError("Please upload your photo.");
    if (photoFile.size > 3 * 1024 * 1024) return setError("Photo must be under 3 MB.");
    if (documentFile && documentFile.size > 3 * 1024 * 1024) return setError("ID document must be under 3 MB.");
    if (!agreed) return setError("Please click 'I Agree' to accept the admission terms.");

    let plan: Record<string, unknown> | null = null;
    if (selectedPkg) {
      const unit = String(selectedPkg.duration_unit || "month");
      const dv = Number(selectedPkg.duration_value || 1);
      plan = {
        packageId: String(selectedPkg.package_id),
        planName: String(selectedPkg.package_name),
        durationMonths: unit === "month" ? dv : 0,
        durationDays: unit === "day" ? dv : 0,
        feeAmount: Number(selectedPkg.final_price || 0),
        amountPaid: 0,
        startDate: planStartDate,
        paymentMethod: "Pay at Studio",
      };
    }

    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("payload", JSON.stringify({ ...form, liabilityAccepted: true, liabilityAcceptedAt: agreed ? agreedAt || new Date().toISOString() : "", plan }));
      fd.append("photo", photoFile);
      if (documentFile) fd.append("document", documentFile);
      const res = await fetch("/api/admission", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.message || "Unable to submit admission.");
        return;
      }
      setResult(data as Result);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const field = "w-full rounded-xl border border-zinc-700 bg-black p-3 text-white outline-none focus:border-brand-orange";
  const label = "mb-1 block text-sm font-medium text-zinc-400";

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%)]" />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Admission</p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">New Member Admission</h1>
        <p className="mt-3 text-zinc-400">Fill your details, upload a photo and accept the terms. You&apos;ll receive your Member ID and QR code instantly.</p>

        {result?.ok ? (
          <div className="mt-8 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-center sm:p-8">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-3 text-2xl font-bold text-white">Admission Submitted!</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Your Member ID: <span className="font-mono text-lg font-bold text-brand-orange">{result.memberId}</span>
            </p>
            {result.memberId ? (
              <div className="mt-4 flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr?text=${encodeURIComponent(String(result.memberId))}&size=280`} alt="Member QR code" className="h-56 w-56 rounded-2xl bg-white p-3" />
                <p className="mt-2 text-xs text-zinc-500">Show this QR at the studio for check-in.</p>
              </div>
            ) : null}
            <p className="mt-4 text-sm text-zinc-400">Our team will confirm your payment and activate your membership plan.</p>
            <CheckSpamNote />
            <button
              onClick={() => {
                setResult(null);
                setAgreed(false);
                setAgreedAt("");
                setPhotoFile(null);
                setPhotoPreview("");
                setDocumentFile(null);
                setPackageId("");
              }}
              className="mt-4 rounded-xl bg-zinc-800 px-5 py-2.5 text-sm text-zinc-200 hover:bg-zinc-700"
            >
              Submit another admission
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
            <section className="space-y-4">
              <h2 className="text-lg font-bold text-white">Personal Details</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Full Name *</label>
                  <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Your full name" className={field} />
                </div>
                <div>
                  <label className={label}>Mobile Number *</label>
                  <input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} inputMode="numeric" placeholder="10-digit mobile number" className={field} />
                </div>
                <div>
                  <label className={label}>Email Address</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className={field} />
                </div>
                <div>
                  <label className={label}>Date of Birth</label>
                  <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className={field} />
                </div>
                <div>
                  <label className={label}>Gender</label>
                  <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={field}>
                    <option value="">Select gender</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Joining Date</label>
                  <input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className={field} />
                </div>
                <div>
                  <label className={label}>Batch Timing *</label>
                  <select required value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} className={field}>
                    <option value="">Select batch timing</option>
                    {batches.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>Address</label>
                  <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Residential address" className={field} />
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>Fitness Goal</label>
                  <select value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} className={field}>
                    <option>Weight Loss</option>
                    <option>Weight Gain</option>
                    <option>Weight Maintenance</option>
                    <option>General Fitness</option>
                    <option>Strength &amp; Conditioning</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-lg font-bold text-white">Emergency Contact</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={label}>Contact Name *</label>
                  <input required value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} placeholder="Who to contact" className={field} />
                </div>
                <div>
                  <label className={label}>Contact Phone *</label>
                  <input required value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} inputMode="numeric" placeholder="Phone number" className={field} />
                </div>
                <div>
                  <label className={label}>Relation</label>
                  <input value={form.emergencyContactRelation} onChange={(e) => setForm({ ...form, emergencyContactRelation: e.target.value })} placeholder="Parent / Spouse / Friend" className={field} />
                </div>
              </div>
              <div>
                <label className={label}>Health Conditions / Allergies (optional)</label>
                <textarea rows={2} value={form.healthInfo} onChange={(e) => setForm({ ...form, healthInfo: e.target.value })} placeholder="Injuries, medical conditions, allergies..." className={field} />
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-lg font-bold text-white">Photo &amp; ID</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Member Photo * (image, max 3 MB)</label>
                  <input type="file" accept="image/*" onChange={(e) => onPhotoChange(e.target.files?.[0] || null)} className="w-full rounded-xl border border-zinc-700 bg-black p-2.5 text-sm text-zinc-300" />
                  {photoPreview ? (
                    <div className="mt-3 flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoPreview} alt="Photo preview" className="h-24 w-24 rounded-xl border border-zinc-700 object-cover" />
                      <button type="button" onClick={() => onPhotoChange(null)} className="text-xs text-red-300 underline">Remove photo</button>
                    </div>
                  ) : <p className="mt-1 text-xs text-zinc-500">Photo is required. Preview will appear here.</p>}
                </div>
                <div>
                  <label className={label}>ID Card / Document (optional — PDF or image)</label>
                  <input type="file" accept="application/pdf,image/*" onChange={(e) => setDocumentFile(e.target.files?.[0] || null)} className="w-full rounded-xl border border-zinc-700 bg-black p-2.5 text-sm text-zinc-300" />
                  {documentFile ? <p className="mt-1 text-xs text-zinc-400">Selected: {documentFile.name}</p> : null}
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-lg font-bold text-white">Membership Plan (optional — pay at studio)</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Select Plan</label>
                  <select value={packageId} onChange={(e) => setPackageId(e.target.value)} className={field}>
                    <option value="">No plan selected</option>
                    {packages.map((p) => (
                      <option key={p.package_id} value={p.package_id}>{p.package_name} — Rs {Number(p.final_price || 0).toLocaleString("en-IN")}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>Plan Start Date</label>
                  <input type="date" value={planStartDate} onChange={(e) => setPlanStartDate(e.target.value)} className={field} />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-700 bg-black/40 p-4">
              <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-brand-orange">
                <ShieldCheck size={15} /> Admission Terms &amp; Liability Waiver
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-zinc-300">
                <li>Participation in workouts and activities is completely voluntary.</li>
                <li>Wani&apos;s Club Level Up is not liable for any injury, health issue or loss arising during training, unless caused by gross negligence.</li>
                <li>I agree to follow trainer instructions and complete warm-up/cool-down routines.</li>
                <li>I agree to disclose relevant health conditions, injuries and allergies.</li>
                <li>I agree to follow the club rules, etiquette and batch timings.</li>
                <li>Membership fees are period-based, non-transferable and non-refundable subject to applicable law.</li>
              </ul>
              <button
                type="button"
                onClick={() => {
                  const next = !agreed;
                  setAgreed(next);
                  setAgreedAt(next ? new Date().toISOString() : "");
                }}
                className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${agreed ? "bg-emerald-500 text-black" : "bg-brand-orange text-black hover:brightness-110"}`}
              >
                {agreed ? "✓ Agreed to the Admission Terms" : "I Agree"}
              </button>
              {agreed ? <p className="mt-2 text-center text-[11px] text-zinc-400">Full rules &amp; regulations are included in the admission PDF emailed to you.</p> : null}
            </section>

            {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}

            <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black transition hover:brightness-110 disabled:opacity-60">
              {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : null}
              {isSubmitting ? "Submitting Admission..." : "Submit Admission"}
            </button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
