"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, MessageCircle, History, CheckCircle2, XCircle, CalendarOff, Trash2, HeartHandshake, Save } from "lucide-react";
import { getRandomAbsentMotivation } from "@/lib/attendanceMessages";

type AttendanceMember = {
  member_id: string;
  full_name: string;
  mobile: string;
  email?: string;
  batch: string;
  pipeline_status?: string;
  plan_name: string;
  expiry_date: string;
  days_left: string | number;
  subscription_status: string;
  attendance_status: "PRESENT" | "ABSENT" | "";
  is_holiday?: boolean;
  holiday_reason?: string;
};

type HistoryRow = { attendance_id: string; attendance_date: string; status: string; batch: string; marked_by: string; marked_at: string };
type HolidayRow = { holiday_id: string; holiday_date: string; batch?: string; reason?: string; created_by?: string; created_at?: string };
type DraftStatus = "PRESENT" | "ABSENT";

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

export default function AdminAttendancePage() {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [date, setDate] = useState(today);
  const [batches, setBatches] = useState<string[]>([]);
  const [batch, setBatch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [members, setMembers] = useState<AttendanceMember[]>([]);
  const [draft, setDraft] = useState<Record<string, DraftStatus>>({});
  const [isSunday, setIsSunday] = useState(false);
  const [holidayAll, setHolidayAll] = useState(false);
  const [holidayReason, setHolidayReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [historyMember, setHistoryMember] = useState<AttendanceMember | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [holidayDate, setHolidayDate] = useState(today);
  const [holidayScope, setHolidayScope] = useState<"ALL" | "BATCH">("ALL");
  const [holidayBatch, setHolidayBatch] = useState("");
  const [holidayReasonInput, setHolidayReasonInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false); })
      .catch(() => router.push("/admin-login"));
    fetch("/api/public/batch-timings")
      .then((r) => r.json())
      .then((d) => {
        const list: string[] = Array.isArray(d?.batches) ? d.batches : [];
        setBatches(list);
        let saved = "";
        try { saved = localStorage.getItem("attendance_last_batch") || ""; } catch { saved = ""; }
        setBatch(saved && list.includes(saved) ? saved : list[0] || "");
      })
      .catch(() => {});
  }, [router]);

  const loadHolidays = useCallback(async (t: string) => {
    if (!t) return;
    try {
      const d = await adminAction<{ holidays?: HolidayRow[] }>(t, "listHolidays");
      setHolidays(Array.isArray(d.holidays) ? d.holidays : []);
    } catch { setHolidays([]); }
  }, []);

  const loadData = useCallback(async (t: string, targetBatch: string) => {
    if (!t) return;
    if (!targetBatch) { setMembers([]); setDraft({}); return; }
    setLoading(true); setMessage("");
    try {
      const d = await adminAction<{ members?: AttendanceMember[]; isSunday?: boolean; holidayAll?: boolean; holidayReason?: string }>(t, "listAttendance", { date, batch: targetBatch, includeInactive });
      if (d.ok === false) setMessage(d.message || "Failed to load attendance.");
      const list = Array.isArray(d.members) ? d.members : [];
      setMembers(list);
      const initialDraft: Record<string, DraftStatus> = {};
      for (const m of list) {
        if (m.attendance_status === "PRESENT" || m.attendance_status === "ABSENT") initialDraft[m.member_id] = m.attendance_status;
      }
      setDraft(initialDraft);
      setIsSunday(Boolean(d.isSunday));
      setHolidayAll(Boolean(d.holidayAll));
      setHolidayReason(String(d.holidayReason || ""));
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, [date, includeInactive]);

  useEffect(() => { if (token && !checking) loadData(token, batch); }, [token, checking, batch, loadData]);
  useEffect(() => { if (token && !checking) loadHolidays(token); }, [token, checking, loadHolidays]);

  const noAttendance = isSunday || holidayAll;

  const effectiveStatus = (m: AttendanceMember): "PRESENT" | "ABSENT" | "" =>
    m.is_holiday ? "" : draft[m.member_id] ?? m.attendance_status ?? "";

  const summary = useMemo(() => {
    let present = 0, absent = 0, unmarked = 0;
    for (const m of members) {
      const st = m.is_holiday ? "" : draft[m.member_id] ?? m.attendance_status ?? "";
      if (st === "PRESENT") present++;
      else if (st === "ABSENT") absent++;
      else unmarked++;
    }
    return { present, absent, unmarked, total: members.length };
  }, [members, draft]);

  const hasUnsaved = useMemo(
    () => members.some((m) => !m.is_holiday && (draft[m.member_id] ?? "") !== (m.attendance_status || "")),
    [members, draft]
  );

  const setStatus = (m: AttendanceMember, status: DraftStatus) => {
    if (m.is_holiday || noAttendance) return;
    setDraft((prev) => ({ ...prev, [m.member_id]: status }));
  };

  const markAll = (status: DraftStatus) => {
    if (noAttendance) { setMessage("Selected date is a holiday. Attendance cannot be marked."); return; }
    setDraft((prev) => {
      const next = { ...prev };
      for (const m of members) {
        if (!m.is_holiday) next[m.member_id] = status;
      }
      return next;
    });
  };

  const resetDraft = () => {
    const initial: Record<string, DraftStatus> = {};
    for (const m of members) {
      if (m.attendance_status === "PRESENT" || m.attendance_status === "ABSENT") initial[m.member_id] = m.attendance_status;
    }
    setDraft(initial);
    setMessage("");
  };

  const saveAll = async () => {
    if (noAttendance) { setMessage("Selected date is a holiday. Attendance cannot be marked."); return; }
    const records = members
      .filter((m) => !m.is_holiday)
      .map((m) => {
        const st = draft[m.member_id] ?? m.attendance_status ?? "";
        return st ? { memberId: m.member_id, status: st, batch: m.batch || batch } : null;
      })
      .filter(Boolean) as { memberId: string; status: DraftStatus; batch: string }[];
    if (!records.length) { setMessage("Select Present or Absent for at least one member."); return; }
    setSaving(true); setMessage("");
    try {
      const d = await adminAction<{ saved?: number; absentNotified?: number }>(token, "bulkMarkAttendance", { date, records, markedBy: "admin" });
      if (d.ok === false) { setMessage(d.message || "Failed to save attendance."); return; }
      const notified = Number(d.absentNotified || 0);
      setMessage(`Attendance saved for ${d.saved ?? records.length} member(s).${notified > 0 ? ` ${notified} absent email(s) sent.` : ""}`);
      await loadData(token, batch);
    } catch { setMessage("Network error."); }
    finally { setSaving(false); }
  };

  const openWhatsApp = (m: AttendanceMember) => {
    const digits = whatsappDigits(m.mobile);
    if (!digits) { setMessage("No mobile number for this member."); return; }
    const msg = getRandomAbsentMotivation(m.full_name, date).whatsapp;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const sendNurture = async (ids: string[]) => {
    if (!ids.length) { setMessage("No members selected for nurture."); return; }
    if (!window.confirm(`Send motivational email to ${ids.length} member(s)?`)) return;
    setLoading(true); setMessage("");
    try {
      const res = await fetch("/api/admin/attendance/nurture", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, memberIds: ids, date }),
      });
      const d = await res.json();
      setMessage(d?.ok ? `Nurture sent: ${d.emails || 0} email(s), ${d.whatsapps || 0} WhatsApp(s).` : d?.message || "Failed to send nurture.");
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

  const addHoliday = async () => {
    if (!holidayDate) { setMessage("Select a holiday date."); return; }
    if (holidayScope === "BATCH" && !holidayBatch) { setMessage("Select a batch for the holiday."); return; }
    setBusy(true); setMessage("");
    try {
      const d = await adminAction(token, "addHoliday", { date: holidayDate, scope: holidayScope, batch: holidayScope === "BATCH" ? holidayBatch : "", reason: holidayReasonInput || undefined, createdBy: "admin" });
      setMessage(d.message || (d.ok ? "Holiday added." : "Failed."));
      if (d.ok) { setHolidayReasonInput(""); await loadHolidays(token); await loadData(token, batch); }
    } catch { setMessage("Network error."); }
    finally { setBusy(false); }
  };

  const removeHoliday = async (id: string) => {
    if (!window.confirm("Remove this holiday?")) return;
    const d = await adminAction(token, "removeHoliday", { holidayId: id });
    setMessage(d.message || (d.ok ? "Holiday removed." : "Failed."));
    await loadHolidays(token);
    await loadData(token, batch);
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  const absentMembers = members.filter((m) => !m.is_holiday && effectiveStatus(m) === "ABSENT");
  const inactiveIds = members.filter((m) => m.pipeline_status === "ON_BREAK" || m.pipeline_status === "DISCONTINUED").map((m) => m.member_id);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 pb-28 pt-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Daily Attendance</h1>
            <p className="text-sm text-zinc-300">Select date &amp; batch, mark Present/Absent, then Save Attendance.</p>
          </div>
          <button onClick={() => { loadData(token, batch); loadHolidays(token); }} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
          </button>
        </header>

        <div className="sticky top-0 z-20 -mx-4 grid gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border sm:px-4 lg:grid-cols-[170px_1fr_auto]">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-zinc-300">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-zinc-300">Batch</label>
            <select
              value={batch}
              onChange={(e) => {
                setBatch(e.target.value);
                try { localStorage.setItem("attendance_last_batch", e.target.value); } catch { /* ignore */ }
              }}
              className="w-full rounded-xl border border-brand-orange/60 bg-black px-3 py-2 text-sm font-semibold text-white"
            >
              {batches.length === 0 ? <option value="">No batches configured</option> : null}
              {batches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <label className="inline-flex items-center gap-2 pb-2 text-xs text-zinc-300">
              <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} /> Include On Break / Discontinued
            </label>
          </div>
        </div>

        {noAttendance ? (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200">
            <CalendarOff size={18} />
            {isSunday ? "Sunday Holiday — no attendance today." : `Holiday: ${holidayReason || "Holiday"} — no attendance for this date.`}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => markAll("PRESENT")} disabled={noAttendance || !members.length} className="rounded-xl border border-emerald-500/60 px-3 py-2 text-xs font-bold text-emerald-300 disabled:opacity-40">Mark All Present</button>
          <button onClick={() => markAll("ABSENT")} disabled={noAttendance || !members.length} className="rounded-xl border border-red-500/60 px-3 py-2 text-xs font-bold text-red-300 disabled:opacity-40">Mark All Absent</button>
          <button onClick={resetDraft} disabled={!hasUnsaved} className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200 disabled:opacity-40">Reset Changes</button>
          {hasUnsaved ? <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">Unsaved changes</span> : null}
          <div className="ml-auto flex flex-wrap gap-2 text-xs text-zinc-300">
            <span className="rounded-full border border-emerald-500/40 px-3 py-1">Present {summary.present}</span>
            <span className="rounded-full border border-red-500/40 px-3 py-1">Absent {summary.absent}</span>
            <span className="rounded-full border border-zinc-700 px-3 py-1">Unmarked {summary.unmarked}</span>
          </div>
        </div>

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-300">
              <tr><th className="p-3">Member</th><th className="p-3">Mobile</th><th className="p-3">Plan / Expiry</th><th className="p-3">Mark Attendance</th><th className="p-3">Absent WhatsApp</th></tr>
            </thead>
            <tbody>
              {loading && members.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-zinc-400"><Loader2 size={16} className="inline animate-spin" /> Loading...</td></tr>
              ) : members.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-zinc-400">{batch ? "No members in this batch for the selected filters." : "Select a batch to start attendance."}</td></tr>
              ) : null}
              {members.map((m) => {
                const st = effectiveStatus(m);
                const dirty = !m.is_holiday && (draft[m.member_id] ?? "") !== (m.attendance_status || "");
                return (
                  <tr key={m.member_id} className={`border-t border-zinc-800 ${m.is_holiday ? "opacity-60" : dirty ? "bg-amber-500/[0.04]" : ""}`}>
                    <td className="p-3">
                      <p className="font-semibold text-white">{m.full_name}</p>
                      <p className="text-xs text-zinc-400">{m.member_id}{m.pipeline_status && m.pipeline_status !== "ACTIVE" ? ` · ${m.pipeline_status}` : ""}</p>
                    </td>
                    <td className="p-3">{m.mobile}</td>
                    <td className="p-3">
                      {m.plan_name ? <span>{m.plan_name}<br /><span className="text-xs text-zinc-400">{m.expiry_date} {m.days_left !== "" ? `(${m.days_left}d)` : ""}</span></span> : <span className="text-zinc-500">No plan</span>}
                    </td>
                    <td className="p-3">
                      {m.is_holiday ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-200"><CalendarOff size={12} /> {m.holiday_reason || "Holiday"}</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setStatus(m, "PRESENT")}
                            disabled={noAttendance}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-40 ${st === "PRESENT" ? "bg-emerald-500 text-black" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"}`}
                          >
                            <CheckCircle2 size={14} /> Present
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatus(m, "ABSENT")}
                            disabled={noAttendance}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-40 ${st === "ABSENT" ? "bg-red-500 text-black" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"}`}
                          >
                            <XCircle size={14} /> Absent
                          </button>
                          <button onClick={() => openHistory(m)} title="Attendance history" className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-2 text-xs text-zinc-300"><History size={13} /></button>
                          {dirty ? <span className="text-[10px] font-semibold uppercase text-amber-300">unsaved</span> : null}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {st === "ABSENT" ? (
                        <button
                          onClick={() => openWhatsApp(m)}
                          disabled={!whatsappDigits(m.mobile)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/60 px-2.5 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-40"
                        >
                          <MessageCircle size={14} /> WhatsApp
                        </button>
                      ) : <span className="text-xs text-zinc-500">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => sendNurture(absentMembers.map((m) => m.member_id))} disabled={!absentMembers.length} className="inline-flex items-center gap-1 rounded-xl border border-brand-orange/60 px-3 py-2 text-xs font-semibold text-brand-orange disabled:opacity-40"><HeartHandshake size={14} /> Nurture Absent ({absentMembers.length})</button>
          {includeInactive ? (
            <button onClick={() => sendNurture(inactiveIds)} disabled={!inactiveIds.length} className="inline-flex items-center gap-1 rounded-xl border border-sky-500/60 px-3 py-2 text-xs font-semibold text-sky-300 disabled:opacity-40"><HeartHandshake size={14} /> Nurture Inactive ({inactiveIds.length})</button>
          ) : null}
        </div>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
          <h2 className="flex items-center gap-2 text-xl font-bold text-white"><CalendarOff size={19} className="text-brand-orange" /> Holidays / Days Off</h2>
          <p className="mt-1 text-xs text-zinc-300">Sundays are automatically holidays. Add a day off for all batches or a specific batch.</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Holiday Date</label>
              <input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white" />
            </div>
            <div><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Applies To</label>
              <select value={holidayScope} onChange={(e) => setHolidayScope(e.target.value as "ALL" | "BATCH")} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white">
                <option value="ALL">All Batches</option>
                <option value="BATCH">Specific Batch</option>
              </select>
            </div>
            {holidayScope === "BATCH" ? (
              <div><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Batch</label>
                <select value={holidayBatch} onChange={(e) => setHolidayBatch(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white">
                  <option value="">Select batch</option>
                  {batches.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            ) : null}
            <div className="min-w-[180px] flex-1"><label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Reason (optional)</label>
              <input value={holidayReasonInput} onChange={(e) => setHolidayReasonInput(e.target.value)} placeholder="e.g. Festival / Maintenance" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white" />
            </div>
            <button onClick={addHoliday} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black disabled:opacity-60">{busy ? <Loader2 size={15} className="animate-spin" /> : null} Add Holiday</button>
          </div>
          {holidays.length > 0 ? (
            <div className="mt-4 space-y-2">
              {holidays.map((h) => (
                <div key={h.holiday_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-sm">
                  <span><span className="font-semibold text-white">{h.holiday_date}</span> · {h.batch ? `Batch: ${h.batch}` : "All Batches"} {h.reason ? `· ${h.reason}` : ""}</span>
                  <button onClick={() => removeHoliday(h.holiday_id)} className="inline-flex items-center gap-1 rounded-lg border border-red-500/60 px-2 py-1 text-xs text-red-300"><Trash2 size={12} /> Remove</button>
                </div>
              ))}
            </div>
          ) : <p className="mt-3 text-xs text-zinc-400">No custom holidays added yet.</p>}
        </section>
      </div>

      {/* Sticky save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur lg:pl-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-zinc-300">
            {batch ? <span className="font-semibold text-white">{batch}</span> : "No batch"} · {date} · Present {summary.present} · Absent {summary.absent} · Unmarked {summary.unmarked}
            {hasUnsaved ? <span className="ml-2 text-amber-300">• unsaved changes</span> : null}
          </p>
          <button
            onClick={saveAll}
            disabled={saving || loading || noAttendance || !members.length}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {saving ? "Saving..." : "Save Attendance"}
          </button>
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
