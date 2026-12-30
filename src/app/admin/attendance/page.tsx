"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, MessageCircle, History, CheckCircle2, XCircle } from "lucide-react";

type AttendanceMember = {
  member_id: string;
  full_name: string;
  mobile: string;
  email?: string;
  batch: string;
  plan_name: string;
  expiry_date: string;
  days_left: string | number;
  subscription_status: string;
  attendance_status: "PRESENT" | "ABSENT" | "";
};

type HistoryRow = { attendance_id: string; attendance_date: string; status: string; batch: string; marked_by: string; marked_at: string };

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

export default function AdminAttendancePage() {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [date, setDate] = useState(today);
  const [batchFilter, setBatchFilter] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [batches, setBatches] = useState<string[]>([]);
  const [members, setMembers] = useState<AttendanceMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [message, setMessage] = useState("");
  const [historyMember, setHistoryMember] = useState<AttendanceMember | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) router.push("/admin-login"); })
      .catch(() => router.push("/admin-login")).finally(() => setChecking(false));
    fetch("/api/public/batch-timings").then((r) => r.json()).then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); }).catch(() => {});
  }, [router]);

  const loadData = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true); setMessage("");
    try {
      const d = await adminAction<{ members?: AttendanceMember[] }>(t, "listAttendance", { date, batch: batchFilter || undefined, includeInactive });
      if (d.ok === false) setMessage(d.message || "Failed to load attendance.");
      setMembers(Array.isArray(d.members) ? d.members : []);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, [date, batchFilter, includeInactive]);

  useEffect(() => { if (token && !checking) loadData(token); }, [token, checking, loadData]);

  const summary = useMemo(() => {
    let present = 0, absent = 0, unmarked = 0;
    for (const m of members) {
      if (m.attendance_status === "PRESENT") present++;
      else if (m.attendance_status === "ABSENT") absent++;
      else unmarked++;
    }
    return { present, absent, unmarked, total: members.length };
  }, [members]);

  const markOne = async (m: AttendanceMember, status: "PRESENT" | "ABSENT") => {
    setSavingId(m.member_id);
    setMessage("");
    try {
      const d = await adminAction(token, "markAttendance", { memberId: m.member_id, date, status, batch: m.batch, markedBy: "admin" });
      if (d.ok === false) { setMessage(d.message || "Failed to mark attendance."); return; }
      setMembers((prev) => prev.map((x) => (x.member_id === m.member_id ? { ...x, attendance_status: status } : x)));
    } catch { setMessage("Network error."); }
    finally { setSavingId(""); }
  };

  const markAllPresent = async () => {
    const records = members.map((m) => ({ memberId: m.member_id, status: "PRESENT", batch: m.batch }));
    if (!records.length) return;
    setLoading(true);
    try {
      const d = await adminAction(token, "bulkMarkAttendance", { date, records, markedBy: "admin" });
      setMessage(d.message || "Attendance saved.");
      await loadData(token);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  };

  const sendWhatsApp = async (ids: string[], type: "PRESENT" | "ABSENT") => {
    if (!ids.length) { setMessage(`No ${type.toLowerCase()} members to message.`); return; }
    if (!window.confirm(`Send WhatsApp message to ${ids.length} ${type.toLowerCase()} member(s)?`)) return;
    setLoading(true); setMessage("");
    try {
      const res = await fetch("/api/admin/attendance/notify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, date, memberIds: ids, type }),
      });
      const d = await res.json();
      setMessage(d?.ok ? `WhatsApp sent to ${d.sent}/${d.total} member(s).` : d?.message || "Failed to send WhatsApp.");
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  };

  const openHistory = async (m: AttendanceMember) => {
    setHistoryMember(m); setHistoryRows([]); setHistoryLoading(true);
    try {
      const d = await adminAction<{ history?: HistoryRow[] }>(token, "getAttendanceHistory", { memberId: m.member_id, limit: 20 });
      setHistoryRows(Array.isArray(d.history) ? d.history : []);
    } catch { setHistoryRows([]); }
    finally { setHistoryLoading(false); }
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  const presentIds = members.filter((m) => m.attendance_status === "PRESENT").map((m) => m.member_id);
  const absentIds = members.filter((m) => m.attendance_status === "ABSENT").map((m) => m.member_id);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Attendance</h1>
            <p className="text-sm text-zinc-400">Mark members Present / Absent and send WhatsApp updates.</p>
          </div>
          <button onClick={() => loadData(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
          </button>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[["Total Members", summary.total], ["Present", summary.present], ["Absent", summary.absent], ["Unmarked", summary.unmarked]].map(([label, val]) => (
            <div key={String(label)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-300">{String(label)}</p>
              <p className="mt-1 text-2xl font-bold text-white">{String(val)}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Attendance Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white" />
          </div>
          <div><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Batch</label>
            <select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white">
              <option value="">All Batches</option>
              {batches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 pb-2 text-sm text-zinc-200">
            <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} /> Show On Break / Discontinued
          </label>
          <div className="flex flex-wrap gap-2 pb-0.5 sm:ml-auto">
            <button onClick={markAllPresent} disabled={loading || !members.length} className="rounded-xl bg-brand-orange px-3 py-2 text-xs font-bold text-black disabled:opacity-60">Mark All Present</button>
            <button onClick={() => sendWhatsApp(presentIds, "PRESENT")} disabled={!presentIds.length} className="rounded-xl border border-emerald-500/60 px-3 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-40">WhatsApp Present ({presentIds.length})</button>
            <button onClick={() => sendWhatsApp(absentIds, "ABSENT")} disabled={!absentIds.length} className="rounded-xl border border-red-500/60 px-3 py-2 text-xs font-semibold text-red-300 disabled:opacity-40">WhatsApp Absent ({absentIds.length})</button>
          </div>
        </div>

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-300">
              <tr><th className="p-3">Member</th><th className="p-3">Mobile</th><th className="p-3">Batch</th><th className="p-3">Plan / Expiry</th><th className="p-3">Attendance</th><th className="p-3">WhatsApp</th></tr>
            </thead>
            <tbody>
              {members.length === 0 && !loading ? (
                <tr><td colSpan={6} className="p-6 text-center text-zinc-400">No members found for this date / batch.</td></tr>
              ) : null}
              {members.map((m) => (
                <tr key={m.member_id} className="border-t border-zinc-800">
                  <td className="p-3">
                    <p className="font-semibold text-white">{m.full_name}</p>
                    <p className="text-xs text-zinc-400">{m.member_id}</p>
                  </td>
                  <td className="p-3">{m.mobile}</td>
                  <td className="p-3">{m.batch || <span className="text-amber-300">Not assigned</span>}</td>
                  <td className="p-3">
                    {m.plan_name ? <span>{m.plan_name}<br /><span className="text-xs text-zinc-400">{m.expiry_date} {m.days_left !== "" ? `(${m.days_left}d)` : ""}</span></span> : <span className="text-zinc-500">No plan</span>}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => markOne(m, "PRESENT")} disabled={savingId === m.member_id} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${m.attendance_status === "PRESENT" ? "bg-emerald-500 text-black" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"}`}><CheckCircle2 size={13} /> Present</button>
                      <button onClick={() => markOne(m, "ABSENT")} disabled={savingId === m.member_id} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${m.attendance_status === "ABSENT" ? "bg-red-500 text-black" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"}`}><XCircle size={13} /> Absent</button>
                      <button onClick={() => openHistory(m)} className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1.5 text-xs text-zinc-300"><History size={12} /></button>
                    </div>
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => sendWhatsApp([m.member_id], m.attendance_status === "ABSENT" ? "ABSENT" : "PRESENT")}
                      disabled={!m.attendance_status}
                      title={m.attendance_status ? "Send WhatsApp" : "Mark attendance first"}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 disabled:opacity-40"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {historyMember ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm" onClick={() => setHistoryMember(null)}>
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-700 bg-zinc-950 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Attendance History</h3>
                <p className="text-xs text-zinc-400">{historyMember.full_name} · {historyMember.member_id}</p>
              </div>
              <button onClick={() => setHistoryMember(null)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800">✕</button>
            </div>
            <div className="mt-4 space-y-2">
              {historyLoading ? <p className="text-sm text-zinc-400"><Loader2 size={14} className="inline animate-spin" /> Loading...</p>
                : historyRows.length === 0 ? <p className="text-sm text-zinc-500">No attendance records yet.</p>
                : historyRows.map((h) => (
                  <div key={h.attendance_id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-2 text-sm">
                    <span>{h.attendance_date} · {h.batch || "—"}</span>
                    <span className={h.status === "PRESENT" ? "font-bold text-emerald-300" : "font-bold text-red-300"}>{h.status}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
