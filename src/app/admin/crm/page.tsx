"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Phone, Mail, Target, X, CalendarClock, StickyNote, Plus, Download } from "lucide-react";

type StageKey = "ENQUIRY" | "REGISTERED" | "INTERESTED" | "CONFUSED" | "NOT_INTERESTED";

type Lead = {
  lead_id: string;
  full_name: string;
  mobile: string;
  email: string;
  goal: string;
  message: string;
  source: string;
  stage: StageKey;
  assigned_to?: string;
  created_at: string;
  updated_at: string;
  note_count?: number;
  next_follow_up?: string;
};

type Note = {
  note_id: string;
  lead_id: string;
  note_type: string;
  content: string;
  follow_up_date: string;
  created_by: string;
  created_at: string;
};

const STAGES: { key: StageKey; label: string; accent: string }[] = [
  { key: "ENQUIRY", label: "Enquiry", accent: "border-sky-500/60" },
  { key: "REGISTERED", label: "Registered", accent: "border-emerald-500/60" },
  { key: "INTERESTED", label: "Interested", accent: "border-brand-orange/70" },
  { key: "CONFUSED", label: "Confused", accent: "border-amber-500/60" },
  { key: "NOT_INTERESTED", label: "Not Interested", accent: "border-red-500/50" },
];

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

export default function AdminCrmPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [dragOverStage, setDragOverStage] = useState<StageKey | null>(null);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [showNewLead, setShowNewLead] = useState(false);
  const [exporting, setExporting] = useState(false);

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

  const loadLeads = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true);
    setMessage("");
    try {
      const d = await adminAction<{ leads?: Lead[] }>(t, "listLeads");
      if (d.ok === false) setMessage(d.message || "Failed to load leads.");
      setLeads(Array.isArray(d.leads) ? d.leads : []);
    } catch {
      setMessage("Network error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token && !checking) loadLeads(token);
  }, [token, checking, loadLeads]);

  const moveLead = async (leadId: string, stage: StageKey) => {
    setLeads((prev) => prev.map((l) => (l.lead_id === leadId ? { ...l, stage } : l)));
    setSelected((prev) => (prev && prev.lead_id === leadId ? { ...prev, stage } : prev));
    const d = await adminAction(token, "updateLeadStage", { leadId, stage, assignedTo: "admin" });
    if (d.ok === false) {
      setMessage(d.message || "Failed to update stage.");
      loadLeads(token);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((l) =>
      [l.full_name, l.mobile, l.email, l.goal, l.message].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [leads, search]);

  const exportExcel = async () => {
    setExporting(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/crm-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        setMessage("Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crm-leads-${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Export failed.");
    } finally {
      setExporting(false);
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="animate-spin" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Lead CRM</h1>
            <p className="text-sm text-zinc-400">Drag cards between stages, add notes and schedule follow-ups.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, mobile, email..."
              className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white outline-none focus:border-brand-orange"
            />
            <a href="/admin" className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800">Main Admin</a>
            <a href="/admin/members" className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800">Members</a>
            <button onClick={exportExcel} disabled={exporting} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-60">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Export Excel
            </button>
            <button onClick={() => setShowNewLead(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black hover:brightness-110">
              <Plus size={16} /> New Lead
            </button>
            <button onClick={() => loadLeads(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        {message && <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div>}

        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.map((stage) => {
            const stageLeads = filtered.filter((l) => String(l.stage).toUpperCase() === stage.key);
            return (
              <div
                key={stage.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage.key);
                }}
                onDragLeave={() => setDragOverStage((s) => (s === stage.key ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  const leadId = e.dataTransfer.getData("text/plain");
                  if (leadId) moveLead(leadId, stage.key);
                }}
                className={`min-w-[270px] flex-1 rounded-2xl border-t-4 bg-zinc-900/50 p-3 transition ${stage.accent} ${
                  dragOverStage === stage.key ? "ring-2 ring-brand-orange/60" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide">{stage.label}</h2>
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">{stageLeads.length}</span>
                </div>

                <div className="space-y-3">
                  {stageLeads.length === 0 && <p className="rounded-xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">Drop leads here</p>}
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.lead_id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", lead.lead_id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => setSelected(lead)}
                      className="cursor-grab rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-sm transition hover:border-brand-orange/50 active:cursor-grabbing"
                    >
                      <p className="font-semibold text-white">{lead.full_name}</p>
                      <p className="text-xs text-zinc-400">{lead.lead_id} · {lead.goal || "No goal"}</p>
                      <div className="mt-2 space-y-1 text-xs text-zinc-400">
                        {lead.mobile ? <p className="flex items-center gap-1"><Phone size={12} /> {lead.mobile}</p> : null}
                        {lead.email ? <p className="flex items-center gap-1 break-all"><Mail size={12} /> {lead.email}</p> : null}
                      </div>
                      {lead.next_follow_up ? (
                        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-orange/15 px-2 py-0.5 text-[11px] font-semibold text-brand-orange">
                          <CalendarClock size={11} /> Follow-up {lead.next_follow_up}
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500">{Number(lead.note_count || 0)} notes</span>
                        <select
                          value={lead.stage}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => moveLead(lead.lead_id, e.target.value as StageKey)}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
                        >
                          {STAGES.map((s) => (
                            <option key={s.key} value={s.key}>{s.label}</option>
                          ))}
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

      {selected ? (
        <LeadDetail
          token={token}
          lead={selected}
          onClose={() => setSelected(null)}
          onUpdated={() => {
            loadLeads(token);
          }}
          onSetStage={(stage) => moveLead(selected.lead_id, stage)}
        />
      ) : null}

      {showNewLead ? (
        <NewLeadModal
          token={token}
          onClose={() => setShowNewLead(false)}
          onCreated={() => {
            setShowNewLead(false);
            loadLeads(token);
          }}
        />
      ) : null}
    </main>
  );
}

function NewLeadModal({ token, onClose, onCreated }: { token: string; onClose: () => void; onCreated: () => void }) {
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("General Fitness");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (!fullName.trim()) return setError("Name is required.");
    if (!mobile.trim() && !email.trim()) return setError("Mobile or email is required.");
    setSaving(true);
    setError("");
    try {
      const d = await adminAction(token, "createLead", {
        fullName: fullName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        goal,
        message: message.trim(),
        source: "Admin / Manual",
      });
      if (d.ok === false) {
        setError(d.message || "Failed to create lead.");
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
      <div className="w-full max-w-md rounded-3xl border border-zinc-700 bg-zinc-950 p-6">
        <div className="flex items-start justify-between">
          <h3 className="text-xl font-bold text-white">New Lead</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
        </div>
        <div className="mt-4 space-y-3">
          <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="numeric" placeholder="Mobile number" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          </div>
          <select value={goal} onChange={(e) => setGoal(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange">
            <option>Weight Loss</option>
            <option>Weight Gain</option>
            <option>Weight Maintenance</option>
            <option>General Fitness</option>
            <option>Strength &amp; Conditioning</option>
          </select>
          <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message / enquiry details" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button onClick={save} disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 font-bold text-black disabled:opacity-60">
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />} {saving ? "Saving..." : "Create Lead"}
          </button>
        </div>
      </div>
    </div>
  );
}

function LeadDetail({
  token,
  lead,
  onClose,
  onUpdated,
  onSetStage,
}: {
  token: string;
  lead: Lead;
  onClose: () => void;
  onUpdated: () => void;
  onSetStage: (stage: StageKey) => void;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [noteType, setNoteType] = useState<"NOTE" | "FOLLOWUP">("NOTE");
  const [followUpDate, setFollowUpDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [waMessage, setWaMessage] = useState(`Hi ${lead.full_name}, thanks for your interest in Wani's Club Level Up! Let us know if you'd like to know more about our memberships and plans.`);
  const [waSending, setWaSending] = useState(false);
  const [waStatus, setWaStatus] = useState("");

  const sendWhatsApp = async () => {
    if (!lead.mobile) {
      setWaStatus("No mobile number on this lead.");
      return;
    }
    if (!waMessage.trim()) {
      setWaStatus("Write a message first.");
      return;
    }
    setWaSending(true);
    setWaStatus("");
    try {
      const res = await fetch("/api/admin/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, phone: lead.mobile, message: waMessage.trim() }),
      });
      const d = await res.json();
      setWaStatus(d?.ok ? "Message sent on WhatsApp." : d?.message || "Failed to send.");
    } catch {
      setWaStatus("Network error.");
    } finally {
      setWaSending(false);
    }
  };

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const d = await adminAction<{ notes?: Note[] }>(token, "listLeadNotes", { leadId: lead.lead_id });
      setNotes(Array.isArray(d.notes) ? d.notes : []);
    } catch {
      setNotes([]);
    } finally {
      setLoading(false);
    }
  }, [token, lead.lead_id]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const saveNote = async () => {
    if (!content.trim()) {
      setError("Write a note first.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const d = await adminAction(token, "addLeadNote", {
        leadId: lead.lead_id,
        content: content.trim(),
        noteType: followUpDate ? "FOLLOWUP" : noteType,
        followUpDate: followUpDate || "",
        createdBy: "admin",
      });
      if (d.ok === false) {
        setError(d.message || "Failed to save.");
        return;
      }
      setContent("");
      setFollowUpDate("");
      setNoteType("NOTE");
      await loadNotes();
      onUpdated();
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="h-full w-full max-w-lg overflow-y-auto border-l border-zinc-800 bg-zinc-950 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-white">{lead.full_name}</h3>
            <p className="text-xs text-zinc-400">{lead.lead_id} · {lead.source || "Website Enquiry"}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="mt-4 grid gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-sm">
          <p className="flex items-center gap-2 text-zinc-300"><Phone size={14} className="text-brand-orange" /> {lead.mobile || "—"}</p>
          <p className="flex items-center gap-2 text-zinc-300"><Mail size={14} className="text-brand-orange" /> {lead.email || "—"}</p>
          <p className="flex items-center gap-2 text-zinc-300"><Target size={14} className="text-brand-orange" /> Goal: {lead.goal || "—"}</p>
          {lead.message ? <p className="text-zinc-400">Message: {lead.message}</p> : null}
          <p className="text-xs text-zinc-500">Created {lead.created_at}</p>
        </div>

        <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
          <h4 className="text-sm font-bold uppercase tracking-wide text-zinc-200">Send WhatsApp</h4>
          <textarea value={waMessage} onChange={(e) => setWaMessage(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white outline-none focus:border-brand-orange" />
          <div className="mt-2 flex items-center gap-2">
            <button onClick={sendWhatsApp} disabled={waSending} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-black disabled:opacity-60">
              {waSending ? "Sending..." : "Send on WhatsApp"}
            </button>
            {lead.mobile ? <a href={`https://wa.me/${String(lead.mobile).replace(/\D/g, "").length === 10 ? "91" + String(lead.mobile).replace(/\D/g, "") : String(lead.mobile).replace(/\D/g, "")}?text=${encodeURIComponent(waMessage)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-zinc-400 underline">Open WhatsApp Web instead</a> : null}
          </div>
          {waStatus ? <p className="mt-2 text-xs text-zinc-300">{waStatus}</p> : null}
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs uppercase tracking-wide text-zinc-400">Stage</label>
          <select
            value={lead.stage}
            onChange={(e) => onSetStage(e.target.value as StageKey)}
            className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white"
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </div>

        <div className="mt-6">
          <h4 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-zinc-200">
            <StickyNote size={15} className="text-brand-orange" /> Notes &amp; Follow-ups
          </h4>

          <div className="mt-3 space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              placeholder="Add a note or follow-up details..."
              className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white outline-none focus:border-brand-orange"
            />
            <div className="flex flex-wrap gap-2">
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as "NOTE" | "FOLLOWUP")}
                className="rounded-lg border border-zinc-700 bg-black px-2 py-1.5 text-xs text-white"
              >
                <option value="NOTE">Note</option>
                <option value="FOLLOWUP">Follow-up</option>
              </select>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-black px-2 py-1.5 text-xs text-white"
                title="Follow-up date"
              />
              <button
                onClick={saveNote}
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-orange px-3 py-1.5 text-xs font-bold text-black disabled:opacity-60"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Save
              </button>
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-zinc-400"><Loader2 size={14} className="inline animate-spin" /> Loading notes...</p>
          ) : notes.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No notes yet.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {notes.map((n) => (
                <div key={n.note_id} className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-zinc-500">
                    <span>{n.note_type === "FOLLOWUP" ? "Follow-up" : "Note"} · {n.created_by}</span>
                    <span>{n.created_at}</span>
                  </div>
                  <p className="mt-1 text-sm text-zinc-200">{n.content}</p>
                  {n.follow_up_date ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-orange">
                      <CalendarClock size={12} /> Follow-up: {n.follow_up_date}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
