"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Phone, MessageCircle, CheckCircle2 } from "lucide-react";
import { getRandomNurtureMotivation } from "@/lib/attendanceMessages";

type PipelineKey = "ACTIVE" | "ON_BREAK" | "DISCONTINUED";

type MemberRow = {
  member_id: string;
  full_name: string;
  mobile: string;
  email?: string;
  batch?: string;
  pipeline_status: PipelineKey;
  plan_name?: string;
  expiry_date?: string;
  subscription_status?: string;
  days_left?: string | number;
};

const COLUMNS: { key: PipelineKey; label: string; accent: string }[] = [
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

function whatsappDigits(phone: string): string {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return digits;
}

export default function AdminFollowUpPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [dragOver, setDragOver] = useState<PipelineKey | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false); })
      .catch(() => router.push("/admin-login"));
  }, [router]);

  const loadMembers = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true); setMessage("");
    try {
      const d = await adminAction<{ members?: MemberRow[] }>(t, "listMembershipPipeline");
      if (d.ok === false) setMessage(d.message || "Failed to load members.");
      setMembers(Array.isArray(d.members) ? d.members : []);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (token && !checking) loadMembers(token); }, [token, checking, loadMembers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const stage = String(m.pipeline_status).toUpperCase();
      if (stage !== "ON_BREAK" && stage !== "DISCONTINUED") return false;
      if (!q) return true;
      return [m.full_name, m.member_id, m.mobile, m.email, m.batch, m.plan_name].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [members, search]);

  const moveMember = async (memberId: string, stage: PipelineKey) => {
    setMembers((prev) => prev.map((m) => (m.member_id === memberId ? { ...m, pipeline_status: stage } : m)));
    const d = await adminAction(token, "updateMemberPipeline", { memberId, stage });
    setMessage(d.message || (d.ok ? "Follow-up pipeline updated." : "Failed to update."));
    if (d.ok === false) loadMembers(token);
  };

  const callMember = (m: MemberRow) => {
    const digits = whatsappDigits(m.mobile);
    if (!digits) { setMessage(`No mobile number for ${m.full_name}.`); return; }
    window.location.href = `tel:+${digits}`;
  };

  const whatsappMember = (m: MemberRow) => {
    const digits = whatsappDigits(m.mobile);
    if (!digits) { setMessage(`No mobile number for ${m.full_name}.`); return; }
    const msg = getRandomNurtureMotivation(m.full_name).whatsapp;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  const onBreakCount = filtered.filter((m) => String(m.pipeline_status).toUpperCase() === "ON_BREAK").length;
  const discontinuedCount = filtered.filter((m) => String(m.pipeline_status).toUpperCase() === "DISCONTINUED").length;

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Follow Up Pipeline</h1>
            <p className="text-sm text-zinc-300">Call or WhatsApp members who are on break or discontinued and motivate them to return.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, mobile, ID..." className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white outline-none focus:border-brand-orange" />
            <button onClick={() => loadMembers(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-amber-200">On Break: {onBreakCount}</span>
          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-red-200">Discontinued: {discontinuedCount}</span>
        </div>

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const list = filtered.filter((m) => String(m.pipeline_status).toUpperCase() === col.key);
            return (
              <div
                key={col.key}
                onDragOver={(e) => { e.preventDefault(); setDragOver(col.key); }}
                onDragLeave={() => setDragOver((s) => (s === col.key ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(null);
                  const id = e.dataTransfer.getData("text/plain");
                  if (id) moveMember(id, col.key);
                }}
                className={`min-w-[320px] flex-1 rounded-2xl border-t-4 bg-zinc-900/50 p-3 transition ${col.accent} ${dragOver === col.key ? "ring-2 ring-brand-orange/60" : ""}`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide">{col.label}</h2>
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-200">{list.length}</span>
                </div>
                <div className="space-y-3">
                  {list.length === 0 && <p className="rounded-xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-400">No members here</p>}
                  {list.map((m) => (
                    <div
                      key={m.member_id}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", m.member_id); e.dataTransfer.effectAllowed = "move"; }}
                      className="cursor-grab rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-sm transition hover:border-brand-orange/50 active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">{m.full_name}</p>
                          <p className="text-xs text-zinc-400">{m.member_id}{m.batch ? ` · ${m.batch}` : ""}</p>
                        </div>
                        {m.plan_name ? <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-300">{m.plan_name}</span> : null}
                      </div>
                      <p className="mt-2 text-base font-bold tracking-wide text-brand-orange">{m.mobile || "No mobile number"}</p>
                      {m.expiry_date ? (
                        <p className="text-xs text-zinc-400">Expiry {m.expiry_date} {m.days_left !== "" && m.days_left !== undefined ? `(${m.days_left}d)` : ""} · {m.subscription_status || ""}</p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          onClick={() => callMember(m)}
                          disabled={!whatsappDigits(m.mobile)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-black disabled:opacity-40"
                        >
                          <Phone size={14} /> Call
                        </button>
                        <button
                          onClick={() => whatsappMember(m)}
                          disabled={!whatsappDigits(m.mobile)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 disabled:opacity-40"
                        >
                          <MessageCircle size={14} /> WhatsApp
                        </button>
                        <button
                          onClick={() => moveMember(m.member_id, "ACTIVE")}
                          title="Mark as rejoined / active"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-orange/60 px-3 py-2 text-xs font-semibold text-brand-orange"
                        >
                          <CheckCircle2 size={14} /> Rejoined
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-end">
                        <select
                          value={m.pipeline_status}
                          onChange={(e) => moveMember(m.member_id, e.target.value as PipelineKey)}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                        >
                          <option value="ON_BREAK">On Break</option>
                          <option value="DISCONTINUED">Discontinued</option>
                          <option value="ACTIVE">Active</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
