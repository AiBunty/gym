"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, RefreshCw, MessageCircle, Mail, MailCheck, ArrowLeft } from "lucide-react";
import { TableToolbar, useTablePagination } from "@/components/admin/TableControls";

type ReportRow = {
  member_id: string;
  full_name: string;
  mobile: string;
  email?: string;
  batch: string;
  pipeline_status?: string;
  present: number;
  absent: number;
  total_marked: number;
  attendance_percent: number;
};

type ReportSummary = { totalMembers: number; totalPresent: number; totalAbsent: number; averagePercent: number };

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

function monthLabel(month: string): string {
  try {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return month;
  }
}

function whatsappDigits(phone: string): string {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return digits;
}

export default function AttendanceReportPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [batches, setBatches] = useState<string[]>([]);
  const [batch, setBatch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false); })
      .catch(() => router.push("/admin-login"));
    fetch("/api/public/batch-timings").then((r) => r.json()).then((d) => { if (Array.isArray(d?.batches)) setBatches(d.batches); }).catch(() => {});
  }, [router]);

  const loadReport = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true); setMessage("");
    try {
      const d = await adminAction<{ members?: ReportRow[]; summary?: ReportSummary }>(t, "getMonthlyAttendanceReport", {
        month,
        batch: batch || undefined,
        includeInactive,
      });
      if (d.ok === false) setMessage(d.message || "Failed to load report.");
      setRows(Array.isArray(d.members) ? d.members : []);
      setSummary(d.summary || null);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, [month, batch, includeInactive]);

  useEffect(() => { if (token && !checking) loadReport(token); }, [token, checking, loadReport]);

  const pager = useTablePagination(
    rows,
    (r) => [r.member_id, r.full_name, r.mobile, r.email, r.batch, r.pipeline_status].join(" "),
    50
  );

  const openWhatsApp = (r: ReportRow) => {
    const digits = whatsappDigits(r.mobile);
    if (!digits) { setMessage(`No mobile number for ${r.full_name}.`); return; }
    const text = `Hi ${r.full_name}, here is your attendance summary for ${monthLabel(month)} at Wani's Club Level Up:\n\nPresent: ${r.present} day(s)\nAbsent: ${r.absent} day(s)\nAttendance: ${r.attendance_percent}%${r.batch ? `\nBatch: ${r.batch}` : ""}\n\nKeep showing up — Train • Grow • Thrive!`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const sendEmail = async (memberIds?: string[]) => {
    if (memberIds && memberIds.length === 0) { setMessage("No members to email."); return; }
    const targetRows = memberIds ? rows.filter((r) => memberIds.includes(r.member_id)) : pager.filtered;
    const withEmail = targetRows.filter((r) => r.email).length;
    if (!withEmail) { setMessage("No member email addresses available for this selection."); return; }
    if (!window.confirm(`Send ${monthLabel(month)} attendance report email to ${withEmail} member(s)?`)) return;
    setSending(true); setMessage("");
    try {
      const res = await fetch("/api/admin/attendance/report-email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, month, batch: batch || undefined, includeInactive, memberIds }),
      });
      const d = await res.json();
      setMessage(d?.ok ? `Attendance report email sent to ${d.sent}/${d.total} member(s).${d.failed ? ` ${d.failed} failed.` : ""}` : d?.message || "Failed to send emails.");
    } catch { setMessage("Network error."); }
    finally { setSending(false); }
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link href="/admin/attendance" className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-zinc-300 hover:text-white"><ArrowLeft size={14} /> Daily Attendance</Link>
            <h1 className="mt-1 font-display text-3xl uppercase tracking-wide text-brand-orange">Member Attendance Report</h1>
            <p className="text-sm text-zinc-300">Monthly present / absent summary per member. Send via WhatsApp or email.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => sendEmail()} disabled={sending || !rows.length} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black disabled:opacity-50">
              {sending ? <Loader2 size={16} className="animate-spin" /> : <MailCheck size={16} />} {sending ? "Sending..." : "Email Report to All"}
            </button>
            <button onClick={() => loadReport(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Month</label>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Batch</label>
            <select value={batch} onChange={(e) => setBatch(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm text-white">
              <option value="">All Batches</option>
              {batches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 pb-2 text-sm text-zinc-200">
            <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} /> Include On Break / Discontinued
          </label>
        </div>

        {summary ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Members", summary.totalMembers],
              ["Total Present", summary.totalPresent],
              ["Total Absent", summary.totalAbsent],
              ["Avg Attendance", `${summary.averagePercent}%`],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="text-xs uppercase tracking-wide text-zinc-300">{String(label)}</p>
                <p className="mt-1 text-2xl font-bold text-white">{String(val)}</p>
              </div>
            ))}
          </div>
        ) : null}

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <TableToolbar
          query={pager.query}
          onQueryChange={pager.setQuery}
          pageSize={pager.pageSize}
          onPageSizeChange={pager.setPageSize}
          page={pager.page}
          totalPages={pager.totalPages}
          total={pager.total}
          onPrev={() => pager.setPage(Math.max(1, pager.page - 1))}
          onNext={() => pager.setPage(Math.min(pager.totalPages, pager.page + 1))}
          placeholder="Search members (name, ID, mobile, batch)..."
        />

        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-300">
              <tr><th className="p-3">Member</th><th className="p-3">Mobile</th><th className="p-3">Batch</th><th className="p-3">Present</th><th className="p-3">Absent</th><th className="p-3">Total</th><th className="p-3">Attendance %</th><th className="p-3">Send Report</th></tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-zinc-400"><Loader2 size={16} className="inline animate-spin" /> Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-zinc-400">No members found for this month / batch.</td></tr>
              ) : null}
              {pager.paged.map((r) => (
                <tr key={r.member_id} className="border-t border-zinc-800">
                  <td className="p-3">
                    <p className="font-semibold text-white">{r.full_name}</p>
                    <p className="text-xs text-zinc-400">{r.member_id}{r.pipeline_status && r.pipeline_status !== "ACTIVE" ? ` · ${r.pipeline_status}` : ""}</p>
                  </td>
                  <td className="p-3">{r.mobile || "—"}</td>
                  <td className="p-3">{r.batch || <span className="text-amber-300">Not assigned</span>}</td>
                  <td className="p-3 font-bold text-emerald-300">{r.present}</td>
                  <td className="p-3 font-bold text-red-300">{r.absent}</td>
                  <td className="p-3">{r.total_marked}</td>
                  <td className="p-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${r.attendance_percent >= 75 ? "bg-emerald-500/15 text-emerald-300" : r.attendance_percent >= 50 ? "bg-amber-500/15 text-amber-300" : "bg-red-500/15 text-red-300"}`}>{r.attendance_percent}%</span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => openWhatsApp(r)} disabled={!whatsappDigits(r.mobile)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 disabled:opacity-40"><MessageCircle size={13} /> WhatsApp</button>
                      <button onClick={() => sendEmail([r.member_id])} disabled={!r.email || sending} className="inline-flex items-center gap-1 rounded-lg border border-brand-orange/60 px-2.5 py-1.5 text-xs font-semibold text-brand-orange disabled:opacity-40"><Mail size={13} /> Email</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
