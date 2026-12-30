"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Plus, Download, X, CalendarClock, UserPlus, ShieldCheck } from "lucide-react";

type PipelineKey = "ACTIVE" | "ON_BREAK" | "DISCONTINUED";

type MemberRow = {
  member_id: string;
  full_name: string;
  mobile: string;
  email: string;
  joining_date: string;
  fitness_goal: string;
  batch?: string;
  pipeline_status: PipelineKey;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  subscription_id: string;
  plan_name: string;
  start_date: string;
  expiry_date: string;
  subscription_status: string;
  payment_status: string;
  fee_amount: string | number;
  amount_paid: string | number;
  days_left: string | number;
};

type Subscription = {
  subscription_id: string;
  member_id: string;
  member_name: string;
  mobile: string;
  email: string;
  plan_name: string;
  duration_months: string | number;
  duration_days: string | number;
  start_date: string;
  expiry_date: string;
  fee_amount: string | number;
  amount_paid: string | number;
  payment_status: string;
  status: string;
  payment_method: string;
  days_left: string | number | null;
};

type Pkg = Record<string, unknown>;

const PIPELINES: { key: PipelineKey; label: string; accent: string }[] = [
  { key: "ACTIVE", label: "Active", accent: "border-emerald-500/60" },
  { key: "ON_BREAK", label: "On Break", accent: "border-amber-500/60" },
  { key: "DISCONTINUED", label: "Discontinued", accent: "border-red-500/50" },
];

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

const inr = (n: unknown) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);

export default function AdminMembersPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<"admissions" | "pipeline" | "subscriptions">("pipeline");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [admissions, setAdmissions] = useState<Record<string, unknown>[]>([]);
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [showAdmission, setShowAdmission] = useState(false);
  const [showSubscription, setShowSubscription] = useState(false);
  const [batches, setBatches] = useState<string[]>([]);
  const [editingAdmission, setEditingAdmission] = useState<Record<string, unknown> | null>(null);
  const [qrMember, setQrMember] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    fetch("/api/public/batch-timings").then((r) => r.json()).then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); }).catch(() => {});
  }, []);
  const [exportPipeline, setExportPipeline] = useState("");
  const [exportType, setExportType] = useState<"members" | "admissions" | "subscriptions">("members");
  const [exporting, setExporting] = useState(false);
  const [dragOver, setDragOver] = useState<PipelineKey | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) {
      router.push("/admin-login");
      return;
    }
    setToken(stored);
    fetch("/api/admin/auth/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: stored }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.ok) router.push("/admin-login");
      })
      .catch(() => router.push("/admin-login"))
      .finally(() => setChecking(false));
  }, [router]);

  const loadAll = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true);
    setMessage("");
    try {
      const [sum, pipe, subs, adms, pkgs] = await Promise.all([
        adminAction(t, "getMembershipSummary"),
        adminAction<{ members?: MemberRow[] }>(t, "listMembershipPipeline"),
        adminAction<{ subscriptions?: Subscription[] }>(t, "listMemberSubscriptions"),
        adminAction<{ admissions?: Record<string, unknown>[] }>(t, "listAdmissions"),
        adminAction<{ packages?: Pkg[] }>(t, "listPackagesAdmin"),
      ]);
      setSummary(sum);
      setMembers(Array.isArray(pipe.members) ? pipe.members : []);
      setSubscriptions(Array.isArray(subs.subscriptions) ? subs.subscriptions : []);
      setAdmissions(Array.isArray(adms.admissions) ? adms.admissions : []);
      setPackages(Array.isArray(pkgs.packages) ? pkgs.packages : []);
    } catch {
      setMessage("Network error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token && !checking) loadAll(token);
  }, [token, checking, loadAll]);

  const moveMember = async (memberId: string, stage: PipelineKey) => {
    setMembers((prev) => prev.map((m) => (m.member_id === memberId ? { ...m, pipeline_status: stage } : m)));
    const d = await adminAction(token, "updateMemberPipeline", { memberId, stage });
    if (d.ok === false) {
      setMessage(d.message || "Failed to update pipeline.");
      loadAll(token);
    }
  };

  const exportExcel = async () => {
    setExporting(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/members-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, type: exportType, pipeline: exportType === "members" ? exportPipeline || undefined : undefined }),
      });
      if (!res.ok) {
        setMessage("Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const label =
        exportType === "admissions"
          ? "admissions"
          : exportType === "subscriptions"
            ? "member-subscriptions"
            : `registered-members${exportPipeline ? "-" + exportPipeline.toLowerCase() : ""}`;
      a.download = `${label}-${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage("Export downloaded.");
    } catch {
      setMessage("Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const assignBatch = async (memberId: string, batch: string) => {
    setMembers((prev) => prev.map((m) => (m.member_id === memberId ? { ...m, batch } : m)));
    const d = await adminAction(token, "updateMemberBatch", { memberId, batch });
    setMessage(d.message || (d.ok ? "Batch updated." : "Failed to update batch."));
    if (d.ok === false) loadAll(token);
  };

  const downloadPdf = async (params: { admissionId?: string; memberId?: string }) => {
    setMessage("");
    try {
      const res = await fetch("/api/admin/admissions/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...params }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setMessage(d?.message || "PDF download failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `admission-${params.memberId || params.admissionId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("PDF download failed.");
    }
  };

  const removeAdmission = async (admissionId: string) => {
    if (!window.confirm("Delete this admission? This will remove the admission form and its photo.")) return;
    const d = await adminAction(token, "deleteAdmission", { admissionId });
    setMessage(d.message || (d.ok ? "Admission deleted." : "Failed."));
    loadAll(token);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      [m.full_name, m.member_id, m.mobile, m.email, m.plan_name].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [members, search]);

  const sendWhatsAppSub = async (s: Subscription) => {
    if (!s.mobile) {
      setMessage("No mobile number for this member.");
      return;
    }
    const expired = Number(s.days_left ?? 1) < 0 || String(s.status).toUpperCase() === "EXPIRED";
    const text = expired
      ? `Hi ${s.member_name}, your ${s.plan_name} membership at Wani's Club Level Up expired on ${s.expiry_date}. Please renew to continue your fitness journey.`
      : `Hi ${s.member_name}, your ${s.plan_name} membership at Wani's Club Level Up expires on ${s.expiry_date}. Please renew to continue your fitness journey.`;
    try {
      const res = await fetch("/api/admin/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, phone: s.mobile, message: text }),
      });
      const d = await res.json();
      setMessage(d?.ok ? "WhatsApp reminder sent." : d?.message || "Failed to send WhatsApp.");
    } catch {
      setMessage("Network error.");
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="animate-spin" />
      </main>
    );
  }

  const tabs = [
    { id: "pipeline" as const, label: "Member Pipeline" },
    { id: "admissions" as const, label: "Admissions" },
    { id: "subscriptions" as const, label: "Subscriptions & Fees" },
  ];

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Members &amp; Admissions</h1>
            <p className="text-sm text-zinc-400">Registered member pipeline, admission forms and subscription fee tracking.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search members..." className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white outline-none focus:border-brand-orange" />
            <button onClick={() => loadAll(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        {summary ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Active Members", summary.activeMembers],
              ["On Break", summary.onBreak],
              ["Discontinued", summary.discontinued],
              ["Active Subscriptions", summary.activeSubscriptions],
              ["Expiring Soon (7d)", summary.expiringSoon],
              ["Expired Subscriptions", summary.expiredSubscriptions],
              ["Collected", inr(summary.totalCollected)],
              ["Outstanding", inr(summary.outstanding)],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="text-xs uppercase tracking-wide text-zinc-400">{String(label)}</p>
                <p className="mt-1 text-2xl font-bold text-white">{String(val ?? "-")}</p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${tab === t.id ? "border-brand-orange/60 bg-brand-orange/10 text-brand-orange" : "border-transparent text-zinc-100 hover:bg-zinc-800 hover:text-white"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowAdmission(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black hover:brightness-110">
              <UserPlus size={16} /> New Admission
            </button>
            <button onClick={() => setShowSubscription(true)} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800">
              <Plus size={16} /> Add Subscription
            </button>
            <select value={exportType} onChange={(e) => setExportType(e.target.value as "members" | "admissions" | "subscriptions")} className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-sm text-white">
              <option value="members">Members</option>
              <option value="admissions">Admissions</option>
              <option value="subscriptions">Subscriptions &amp; Fees</option>
            </select>
            <select value={exportPipeline} onChange={(e) => setExportPipeline(e.target.value)} disabled={exportType !== "members"} className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-sm text-white disabled:opacity-50">
              <option value="">All Pipelines</option>
              <option value="ACTIVE">Active</option>
              <option value="ON_BREAK">On Break</option>
              <option value="DISCONTINUED">Discontinued</option>
            </select>
            <button onClick={exportExcel} disabled={exporting} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-60">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Export Excel
            </button>
          </div>
        </div>

        {message && <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div>}

        {tab === "pipeline" && (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {PIPELINES.map((stage) => {
              const stageMembers = filtered.filter((m) => String(m.pipeline_status).toUpperCase() === stage.key);
              return (
                <div
                  key={stage.key}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(stage.key); }}
                  onDragLeave={() => setDragOver((s) => (s === stage.key ? null : s))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const id = e.dataTransfer.getData("text/plain");
                    if (id) moveMember(id, stage.key);
                  }}
                  className={`min-w-[300px] flex-1 rounded-2xl border-t-4 bg-zinc-900/50 p-3 transition ${stage.accent} ${dragOver === stage.key ? "ring-2 ring-brand-orange/60" : ""}`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wide">{stage.label}</h2>
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">{stageMembers.length}</span>
                  </div>
                  <div className="space-y-3">
                    {stageMembers.length === 0 && <p className="rounded-xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">Drop members here</p>}
                    {stageMembers.map((m) => (
                      <div
                        key={m.member_id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.setData("text/plain", m.member_id); e.dataTransfer.effectAllowed = "move"; }}
                        className="cursor-grab rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-sm transition hover:border-brand-orange/50 active:cursor-grabbing"
                      >
                        <p className="font-semibold text-white">{m.full_name}</p>
                        <p className="text-xs text-zinc-400">{m.member_id} · {m.mobile} {m.email ? `· ${m.email}` : ""}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <label className="text-[11px] text-zinc-400">Batch</label>
                          <select
                            value={m.batch || ""}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => assignBatch(m.member_id, e.target.value)}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                          >
                            <option value="">Not assigned</option>
                            {Array.from(new Set([...(m.batch ? [m.batch] : []), ...batches])).map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                        </div>
                        {m.plan_name ? (
                          <div className="mt-2 space-y-1 text-xs text-zinc-400">
                            <p>Plan: <span className="text-zinc-200">{m.plan_name}</span></p>
                            <p>Expiry: <span className="text-zinc-200">{m.expiry_date}</span> {m.subscription_status ? `· ${m.subscription_status}` : ""}</p>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-amber-400">No subscription attached</p>
                        )}
                        {m.days_left !== "" && Number(m.days_left) <= 7 && Number(m.days_left) >= 0 ? (
                          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300"><CalendarClock size={11} /> {m.days_left} days left</p>
                        ) : null}
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button onClick={() => downloadPdf({ memberId: m.member_id })} className="rounded-lg border border-brand-orange/60 bg-brand-orange/10 px-2 py-1 text-[11px] font-semibold text-brand-orange">Admission PDF</button>
                          <button onClick={() => setQrMember({ id: m.member_id, name: m.full_name })} className="rounded-lg border border-zinc-700 px-2 py-1 text-[11px] text-zinc-200">QR</button>
                          <select
                            value={m.pipeline_status}
                            onChange={(e) => moveMember(m.member_id, e.target.value as PipelineKey)}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                          >
                            {PIPELINES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "admissions" && (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-400">
                <tr><th className="p-3">Admission</th><th className="p-3">Member</th><th className="p-3">Mobile</th><th className="p-3">Batch</th><th className="p-3">Emergency</th><th className="p-3">Liability</th><th className="p-3">Date</th><th className="p-3">Actions</th></tr>
              </thead>
              <tbody>
                {admissions.map((a) => (
                  <tr key={String(a.admission_id)} className="border-t border-zinc-800">
                    <td className="p-3">{String(a.admission_id)}</td>
                    <td className="p-3">{String(a.full_name)} ({String(a.member_id)})</td>
                    <td className="p-3">{String(a.mobile)}</td>
                    <td className="p-3">{String(a.batch || "—")}</td>
                    <td className="p-3">{String(a.emergency_contact_name)} · {String(a.emergency_contact_phone)}</td>
                    <td className="p-3">{String(a.liability_accepted) === "true" ? "Accepted" : "—"}</td>
                    <td className="p-3">{String(a.admission_date)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <button onClick={() => downloadPdf({ admissionId: String(a.admission_id) })} className="rounded-lg border border-brand-orange/60 bg-brand-orange/10 px-2 py-1 text-xs font-semibold text-brand-orange">Admission PDF</button>
                        <button onClick={() => setEditingAdmission(a)} className="rounded-lg bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-200">Edit</button>
                        <button onClick={() => setQrMember({ id: String(a.member_id), name: String(a.full_name) })} className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-200">QR</button>
                        <button onClick={() => removeAdmission(String(a.admission_id))} className="rounded-lg border border-red-500/60 px-2 py-1 text-xs text-red-300">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "subscriptions" && (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-400">
                <tr><th className="p-3">Subscription</th><th className="p-3">Member</th><th className="p-3">Plan</th><th className="p-3">Start</th><th className="p-3">Expiry</th><th className="p-3">Days Left</th><th className="p-3">Fee / Paid</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
              </thead>
              <tbody>
                {subscriptions.map((s) => (
                  <tr key={s.subscription_id} className="border-t border-zinc-800">
                    <td className="p-3">{s.subscription_id}</td>
                    <td className="p-3">{s.member_name} ({s.member_id})</td>
                    <td className="p-3">{s.plan_name}</td>
                    <td className="p-3">{s.start_date}</td>
                    <td className="p-3">{s.expiry_date}</td>
                    <td className="p-3">{s.days_left == null ? "—" : s.days_left}</td>
                    <td className="p-3">{inr(s.fee_amount)} / {inr(s.amount_paid)} · {s.payment_status}</td>
                    <td className="p-3">{s.status}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <button onClick={async () => { const d = await adminAction(token, "renewMemberSubscription", { subscriptionId: s.subscription_id, plan: {} }); setMessage(d.message || (d.ok ? "Renewed." : "Failed.")); loadAll(token); }} className="rounded-lg bg-brand-orange px-2 py-1 text-xs font-bold text-black">Renew</button>
                        <button onClick={() => sendWhatsAppSub(s)} className="rounded-lg border border-emerald-500/60 px-2 py-1 text-xs text-emerald-300">WhatsApp</button>
                        {s.status === "CANCELLED" ? (
                          <button onClick={async () => { const d = await adminAction(token, "updateSubscriptionStatus", { subscriptionId: s.subscription_id, status: "ACTIVE" }); setMessage(d.message || "Updated."); loadAll(token); }} className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-200">Reactivate</button>
                        ) : (
                          <button onClick={async () => { const d = await adminAction(token, "updateSubscriptionStatus", { subscriptionId: s.subscription_id, status: "CANCELLED" }); setMessage(d.message || "Updated."); loadAll(token); }} className="rounded-lg border border-red-500/60 px-2 py-1 text-xs text-red-300">Cancel</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdmission && (
        <AdmissionModal
          token={token}
          packages={packages}
          onClose={() => setShowAdmission(false)}
          onCreated={() => { setShowAdmission(false); loadAll(token); }}
        />
      )}
      {showSubscription && (
        <SubscriptionModal
          token={token}
          members={members}
          packages={packages}
          onClose={() => setShowSubscription(false)}
          onCreated={() => { setShowSubscription(false); loadAll(token); }}
        />
      )}
      {editingAdmission && (
        <EditAdmissionModal
          token={token}
          admission={editingAdmission}
          onClose={() => setEditingAdmission(null)}
          onSaved={() => { setEditingAdmission(null); loadAll(token); }}
          onDownloadPdf={() => downloadPdf({ admissionId: String(editingAdmission.admission_id) })}
        />
      )}
      {qrMember && <MemberQRModal member={qrMember} onClose={() => setQrMember(null)} />}
    </main>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      resolve(res.includes(",") ? res.split(",")[1] : res);
    };
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.readAsDataURL(file);
  });
}

function MemberQRModal({ member, onClose }: { member: { id: string; name: string }; onClose: () => void }) {
  const qrUrl = `/api/qr?text=${encodeURIComponent(member.id)}&size=420`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-zinc-700 bg-zinc-950 p-6 text-center">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-bold text-white">Member QR Code</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
        </div>
        <p className="mt-1 text-sm text-zinc-300">{member.name}</p>
        <p className="font-mono text-sm text-brand-orange">{member.id}</p>
        <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrUrl} alt="Member QR" className="h-56 w-56" />
        </div>
        <div className="mt-4 flex justify-center gap-2">
          <a href={qrUrl} download={`member-qr-${member.id}.png`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold text-black"><Download size={14} /> Download QR</a>
          <button onClick={onClose} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200">Close</button>
        </div>
      </div>
    </div>
  );
}

function EditAdmissionModal({ token, admission, onClose, onSaved, onDownloadPdf }: { token: string; admission: Record<string, unknown>; onClose: () => void; onSaved: () => void; onDownloadPdf?: () => void }) {
  const admissionId = String(admission.admission_id || "");
  const memberId = String(admission.member_id || "");
  const [form, setForm] = useState({
    fullName: String(admission.full_name || ""),
    mobile: String(admission.mobile || ""),
    email: String(admission.email || ""),
    dob: String(admission.dob || ""),
    gender: String(admission.gender || ""),
    address: String(admission.address || ""),
    fitnessGoal: String(admission.fitness_goal || "General Fitness"),
    joiningDate: String(admission.joining_date || ""),
    batch: String(admission.batch || ""),
    emergencyContactName: String(admission.emergency_contact_name || ""),
    emergencyContactPhone: String(admission.emergency_contact_phone || ""),
    emergencyContactRelation: String(admission.emergency_contact_relation || ""),
    healthInfo: String(admission.health_info || ""),
  });
  const [batches, setBatches] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/public/batch-timings").then((r) => r.json()).then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); }).catch(() => {});
  }, []);
  const [photoPreview, setPhotoPreview] = useState("");
  const [newPhoto, setNewPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    adminAction<{ ok?: boolean; photo?: { base64?: string; contentType?: string } }>(token, "getMemberPhoto", { memberId })
      .then((d) => {
        if (active && d.ok && d.photo?.base64) setPhotoPreview(`data:${d.photo.contentType || "image/jpeg"};base64,${d.photo.base64}`);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [token, memberId]);

  const onPhotoChange = (file: File | null) => {
    setNewPhoto(file);
    if (file) setPhotoPreview(URL.createObjectURL(file));
  };

  const save = async () => {
    setError("");
    if (!form.fullName.trim()) return setError("Full name is required.");
    if (!form.mobile.trim()) return setError("Mobile number is required.");
    if (newPhoto && newPhoto.size > 3 * 1024 * 1024) return setError("Photo must be under 3 MB.");
    setSaving(true);
    try {
      const d = await adminAction(token, "updateAdmission", { admissionId, ...form });
      if (d.ok === false) {
        setError(d.message || "Failed to update admission.");
        return;
      }
      if (newPhoto) {
        const base64 = await fileToBase64(newPhoto);
        const p = await adminAction(token, "saveMemberPhoto", { memberId, filename: newPhoto.name, contentType: newPhoto.type, base64 });
        if (p.ok === false) {
          setError(p.message || "Failed to save photo.");
          return;
        }
      }
      onSaved();
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const fieldCls = "w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange";
  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 px-4 py-6 backdrop-blur-sm">
      <div className="my-auto w-full max-w-2xl rounded-3xl border border-zinc-700 bg-zinc-950 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-bold text-white">Edit Admission</h3>
            <p className="text-xs text-zinc-400">{admissionId} · Member {memberId}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><label className={labelCls}>Full Name *</label><input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Mobile Number *</label><input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Email Address</label><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Date of Birth</label><input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Gender</label><input value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Joining Date</label><input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Batch Timing</label>
            <select value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} className={fieldCls}>
              <option value="">No batch selected</option>
              {batches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2"><label className={labelCls}>Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={fieldCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Fitness Goal</label>
            <select value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} className={fieldCls}>
              <option>Weight Loss</option><option>Weight Gain</option><option>Weight Maintenance</option><option>General Fitness</option><option>Strength &amp; Conditioning</option>
            </select>
          </div>
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-orange">Emergency Contact</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <div><label className={labelCls}>Contact Name *</label><input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Contact Phone *</label><input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} className={fieldCls} /></div>
          <div><label className={labelCls}>Relation</label><input value={form.emergencyContactRelation} onChange={(e) => setForm({ ...form, emergencyContactRelation: e.target.value })} className={fieldCls} /></div>
        </div>
        <div className="mt-3"><label className={labelCls}>Health Conditions / Allergies</label>
          <textarea rows={2} value={form.healthInfo} onChange={(e) => setForm({ ...form, healthInfo: e.target.value })} className={fieldCls} />
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-orange">Member Photo</p>
        <div className="mt-2 flex flex-wrap items-center gap-4">
          {photoPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoPreview} alt="Member photo" className="h-24 w-24 rounded-xl border border-zinc-700 object-cover" />
          ) : <p className="text-xs text-zinc-500">No photo stored.</p>}
          <div>
            <label className={labelCls}>Re-upload / Replace Photo (image, max 3 MB)</label>
            <input type="file" accept="image/*" onChange={(e) => onPhotoChange(e.target.files?.[0] || null)} className="text-xs text-zinc-300" />
            {newPhoto ? <p className="mt-1 text-[11px] text-zinc-400">New: {newPhoto.name}</p> : null}
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          {onDownloadPdf ? <button onClick={onDownloadPdf} className="rounded-xl border border-brand-orange/60 bg-brand-orange/10 px-4 py-2.5 text-sm font-semibold text-brand-orange">Download Admission PDF</button> : null}
          <button onClick={onClose} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300">Cancel</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">
            {saving ? <Loader2 size={16} className="animate-spin" /> : null} {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function resolvePlanFromPackage(pkg: Pkg | undefined, startDate: string) {
  if (!pkg) return null;
  const unit = String(pkg.duration_unit || "month");
  const dv = Number(pkg.duration_value || 1);
  return {
    packageId: String(pkg.package_id || ""),
    planName: String(pkg.package_name || ""),
    durationMonths: unit === "month" ? dv : 0,
    durationDays: unit === "day" ? dv : 0,
    feeAmount: Number(pkg.final_price || 0),
    startDate,
  };
}

function AdmissionModal({ token, packages, onClose, onCreated }: { token: string; packages: Pkg[]; onClose: () => void; onCreated: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    fullName: "", mobile: "", email: "", dob: "", gender: "", address: "", fitnessGoal: "General Fitness",
    joiningDate: today, batch: "", emergencyContactName: "", emergencyContactPhone: "", emergencyContactRelation: "", healthInfo: "",
  });
  const [batches, setBatches] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/public/batch-timings").then((r) => r.json()).then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); }).catch(() => {});
  }, []);
  const [packageId, setPackageId] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [feeAmount, setFeeAmount] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [liability, setLiability] = useState(false);
  const [liabilityAcceptedAt, setLiabilityAcceptedAt] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const onPhotoChange = (file: File | null) => {
    setPhotoFile(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : "");
  };

  const fieldCls = "w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange";
  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-400";

  const workoutPackages = packages.filter((p) => ["studio_group", "online_group", "studio_personal", "online_personal"].includes(String(p.package_type)));

  const selectPackage = (id: string) => {
    setPackageId(id);
    const pkg = workoutPackages.find((p) => String(p.package_id) === id);
    const resolved = resolvePlanFromPackage(pkg, startDate);
    if (resolved) {
      setFeeAmount(String(resolved.feeAmount));
      setAmountPaid(String(resolved.feeAmount));
    }
  };

  const save = async () => {
    setError("");
    if (!form.fullName.trim()) return setError("Full name is required.");
    if (!form.mobile.trim()) return setError("Mobile number is required.");
    if (!form.batch.trim()) return setError("Please select a batch timing.");
    if (!form.emergencyContactName.trim() || !form.emergencyContactPhone.trim()) return setError("Emergency contact name and phone are required.");
    if (!liability) return setError("Liability waiver acceptance is required.");
    if (!photoFile) return setError("Please upload the member photo.");
    if (photoFile.size > 3 * 1024 * 1024) return setError("Photo must be under 3 MB.");
    if (documentFile && documentFile.size > 3 * 1024 * 1024) return setError("Document must be under 3 MB.");
    setSaving(true);
    try {
      const pkg = workoutPackages.find((p) => String(p.package_id) === packageId);
      const resolved = resolvePlanFromPackage(pkg, startDate);
      const plan = resolved ? {
        packageId: resolved.packageId,
        planName: resolved.planName,
        durationMonths: resolved.durationMonths,
        durationDays: resolved.durationDays,
        feeAmount: Number(feeAmount || resolved.feeAmount),
        amountPaid: Number(amountPaid || feeAmount || resolved.feeAmount),
        startDate,
        paymentMethod,
      } : null;

      const formData = new FormData();
      formData.append("token", token);
      formData.append(
        "payload",
        JSON.stringify({ ...form, liabilityAccepted: true, liabilityAcceptedAt: liabilityAcceptedAt || new Date().toISOString(), plan })
      );
      formData.append("photo", photoFile);
      if (documentFile) formData.append("document", documentFile);

      const res = await fetch("/api/admin/admissions", { method: "POST", body: formData });
      const d = await res.json();
      if (!res.ok || !d?.ok) {
        setError(d?.message || "Failed to create admission.");
        return;
      }
      onCreated();
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 px-4 py-6 backdrop-blur-sm">
      <div className="my-auto w-full max-w-2xl rounded-3xl border border-zinc-700 bg-zinc-950 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-bold text-white">New Member Admission</h3>
            <p className="text-xs text-zinc-400">Capture member details, emergency contact and liability waiver.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><label className={labelCls}>Full Name *</label><input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Enter full name" className={fieldCls} /></div>
          <div><label className={labelCls}>Mobile Number *</label><input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} inputMode="numeric" placeholder="10-digit mobile number" className={fieldCls} /></div>
          <div><label className={labelCls}>Email Address</label><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} type="email" placeholder="you@example.com" className={fieldCls} /></div>
          <div><label className={labelCls}>Date of Birth</label><input value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} type="date" className={fieldCls} /></div>
          <div><label className={labelCls}>Gender</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={fieldCls}>
              <option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option>
            </select>
          </div>
          <div><label className={labelCls}>Joining Date</label><input value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} type="date" className={fieldCls} /></div>
          <div><label className={labelCls}>Batch Timing *</label>
            <select required value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} className={fieldCls}>
              <option value="">Select batch timing</option>
              {batches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2"><label className={labelCls}>Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Residential address" className={fieldCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Fitness Goal</label>
            <select value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} className={fieldCls}>
              <option>Weight Loss</option><option>Weight Gain</option><option>Weight Maintenance</option><option>General Fitness</option><option>Strength &amp; Conditioning</option>
            </select>
          </div>
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-orange">Emergency Contact</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <div><label className={labelCls}>Contact Name *</label><input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} placeholder="Who to contact" className={fieldCls} /></div>
          <div><label className={labelCls}>Contact Phone *</label><input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} inputMode="numeric" placeholder="Phone number" className={fieldCls} /></div>
          <div><label className={labelCls}>Relation</label><input value={form.emergencyContactRelation} onChange={(e) => setForm({ ...form, emergencyContactRelation: e.target.value })} placeholder="Parent / Spouse / Friend" className={fieldCls} /></div>
        </div>
        <div className="mt-3"><label className={labelCls}>Health Conditions / Allergies (optional)</label>
          <textarea rows={2} value={form.healthInfo} onChange={(e) => setForm({ ...form, healthInfo: e.target.value })} placeholder="Injuries, medical conditions, allergies..." className={fieldCls} />
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-orange">Plan &amp; Payment</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <div><label className={labelCls}>Plan</label>
            <select value={packageId} onChange={(e) => selectPackage(e.target.value)} className={fieldCls}>
              <option value="">Select plan (optional)</option>
              {workoutPackages.map((p) => <option key={String(p.package_id)} value={String(p.package_id)}>{String(p.package_name)} — {inr(p.final_price)}</option>)}
            </select>
          </div>
          <div><label className={labelCls}>Plan Start Date</label><input value={startDate} onChange={(e) => setStartDate(e.target.value)} type="date" className={fieldCls} /></div>
          <div><label className={labelCls}>Fee Amount (Rs)</label><input value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} inputMode="numeric" placeholder="e.g. 3000" className={fieldCls} /></div>
          <div><label className={labelCls}>Amount Paid (Rs)</label><input value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} inputMode="numeric" placeholder="e.g. 3000" className={fieldCls} /></div>
          <div><label className={labelCls}>Payment Method</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={fieldCls}>
              <option>Cash</option><option>UPI</option><option>Card</option><option>Bank Transfer</option>
            </select>
          </div>
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-orange">Photo &amp; Documents (emailed with admission PDF for records)</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Member Photo * (image, max 3 MB)</label>
            <input type="file" accept="image/*" onChange={(e) => onPhotoChange(e.target.files?.[0] || null)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-xs text-zinc-300" />
            {photoPreview ? (
              <div className="mt-2 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoPreview} alt="Photo preview" className="h-24 w-24 rounded-xl border border-zinc-700 object-cover" />
                <button type="button" onClick={() => onPhotoChange(null)} className="text-xs text-red-300 underline">Remove photo</button>
              </div>
            ) : <p className="mt-1 text-[11px] text-zinc-500">Photo is required. Preview will appear here.</p>}
          </div>
          <div>
            <label className={labelCls}>ID / Document (PDF or image, optional)</label>
            <input type="file" accept="application/pdf,image/*" onChange={(e) => setDocumentFile(e.target.files?.[0] || null)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-xs text-zinc-300" />
            {documentFile ? <p className="mt-1 text-[11px] text-zinc-400">Selected: {documentFile.name}</p> : null}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-zinc-700 bg-black/40 p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-orange">
            <ShieldCheck size={14} /> Admission Terms &amp; Liability Waiver
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-zinc-300">
            <li>Participation in workouts and activities is completely voluntary.</li>
            <li>Wani&apos;s Club Level Up is not liable for any injury, health issue or loss arising during training, unless caused by gross negligence.</li>
            <li>The member agrees to follow trainer instructions and complete warm-up/cool-down routines.</li>
            <li>The member agrees to disclose relevant health conditions, injuries and allergies.</li>
            <li>The member agrees to follow the club rules, etiquette and batch timings.</li>
            <li>Membership fees are period-based, non-transferable and non-refundable subject to applicable law.</li>
          </ul>
          <p className="mt-2 text-[11px] text-zinc-400">
            The full club rules &amp; regulations, fees rules, nutrition rules and gym etiquette are included in the signed admission PDF and are also published on the{" "}
            <a href="/rules-and-regulations" target="_blank" rel="noopener noreferrer" className="text-brand-orange underline">Rules &amp; Regulations</a> page.
          </p>
          <button
            type="button"
            onClick={() => {
              const next = !liability;
              setLiability(next);
              setLiabilityAcceptedAt(next ? new Date().toISOString() : "");
            }}
            className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              liability ? "bg-emerald-500 text-black" : "bg-brand-orange text-black hover:brightness-110"
            }`}
          >
            {liability ? "✓ Agreed to the Admission Terms" : "I Agree"}
          </button>
          {liability && liabilityAcceptedAt ? (
            <p className="mt-1 text-center text-[11px] text-zinc-400">Accepted on {new Date(liabilityAcceptedAt).toLocaleString("en-IN")}</p>
          ) : null}
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300">Cancel</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} {saving ? "Saving..." : "Complete Admission"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SubscriptionModal({ token, members, packages, onClose, onCreated }: { token: string; members: MemberRow[]; packages: Pkg[]; onClose: () => void; onCreated: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [memberId, setMemberId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [planName, setPlanName] = useState("");
  const [durationMonths, setDurationMonths] = useState("1");
  const [durationDays, setDurationDays] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [feeAmount, setFeeAmount] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const workoutPackages = packages.filter((p) => ["studio_group", "online_group", "studio_personal", "online_personal"].includes(String(p.package_type)));

  const selectPackage = (id: string) => {
    setPackageId(id);
    const pkg = workoutPackages.find((p) => String(p.package_id) === id);
    const resolved = resolvePlanFromPackage(pkg, startDate);
    if (resolved) {
      setPlanName(resolved.planName);
      setDurationMonths(resolved.durationMonths ? String(resolved.durationMonths) : "");
      setDurationDays(resolved.durationDays ? String(resolved.durationDays) : "");
      setFeeAmount(String(resolved.feeAmount));
      setAmountPaid(String(resolved.feeAmount));
    }
  };

  const save = async () => {
    setError("");
    if (!memberId) return setError("Select a member.");
    if (!planName.trim() && !packageId) return setError("Select or enter a plan.");
    if (!durationMonths && !durationDays) return setError("Enter plan duration.");
    setSaving(true);
    try {
      const d = await adminAction(token, "createMemberSubscription", {
        memberId,
        packageId: packageId || undefined,
        planName,
        durationMonths: Number(durationMonths || 0),
        durationDays: Number(durationDays || 0),
        startDate,
        feeAmount: Number(feeAmount || 0),
        amountPaid: Number(amountPaid || feeAmount || 0),
        paymentMethod,
      });
      if (d.ok === false) {
        setError(d.message || "Failed to create subscription.");
        return;
      }
      onCreated();
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-700 bg-zinc-950 p-6">
        <div className="flex items-start justify-between">
          <h3 className="text-xl font-bold text-white">Add Membership Subscription</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
        </div>
        <div className="mt-4 space-y-3">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white">
            <option value="">Select member *</option>
            {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.full_name} ({m.member_id})</option>)}
          </select>
          <select value={packageId} onChange={(e) => selectPackage(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white">
            <option value="">Choose plan from Packages (or enter below)</option>
            {workoutPackages.map((p) => <option key={String(p.package_id)} value={String(p.package_id)}>{String(p.package_name)} — {inr(p.final_price)}</option>)}
          </select>
          <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="Plan name" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          <div className="grid grid-cols-3 gap-3">
            <input value={durationMonths} onChange={(e) => setDurationMonths(e.target.value)} inputMode="numeric" placeholder="Months" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
            <input value={durationDays} onChange={(e) => setDurationDays(e.target.value)} inputMode="numeric" placeholder="Or days" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
            <input value={startDate} onChange={(e) => setStartDate(e.target.value)} type="date" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} inputMode="numeric" placeholder="Fee amount" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
            <input value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} inputMode="numeric" placeholder="Amount paid" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          </div>
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white">
            <option>Cash</option><option>UPI</option><option>Card</option><option>Bank Transfer</option>
          </select>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button onClick={save} disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black disabled:opacity-60">
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />} {saving ? "Saving..." : "Create Subscription"}
          </button>
        </div>
      </div>
    </div>
  );
}
