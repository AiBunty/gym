import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendCustomEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

type ReportRow = {
  member_id: string;
  full_name: string;
  mobile: string;
  email: string;
  batch: string;
  present: number;
  absent: number;
  total_marked: number;
  attendance_percent: number;
};

function formatMonthLabel(month: string): string {
  try {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return month;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const month = String(body.month || new Date().toISOString().slice(0, 7));
    const batch = String(body.batch || "").trim();
    const includeInactive = Boolean(body.includeInactive);
    const selectedIds: string[] = Array.isArray(body.memberIds) ? body.memberIds.map(String) : [];

    const reportRes = await callAppsScript({ action: "getMonthlyAttendanceReport", month, batch: batch || undefined, includeInactive });
    if (!reportRes.ok || !(reportRes.data as { ok?: boolean })?.ok) {
      return NextResponse.json({ ok: false, message: String(reportRes.data?.message || "Unable to load report.") }, { status: 500 });
    }
    const allRows = Array.isArray(reportRes.data.members) ? (reportRes.data.members as ReportRow[]) : [];
    const rows = selectedIds.length ? allRows.filter((r) => selectedIds.includes(String(r.member_id))) : allRows;
    const monthLabel = formatMonthLabel(month);

    let sent = 0;
    let failed = 0;
    for (const r of rows) {
      if (!r.email) { failed++; continue; }
      const name = r.full_name || "Member";
      const subject = `Attendance Report for ${monthLabel} - Wani's Club Level Up`;
      const text = `Hi ${name},\n\nHere is your attendance summary for ${monthLabel} at Wani's Club Level Up:\n\nPresent: ${r.present} day(s)\nAbsent: ${r.absent} day(s)\nAttendance: ${r.attendance_percent}%${r.batch ? `\nBatch: ${r.batch}` : ""}\n\nKeep showing up — every session counts!\nTrain • Grow • Thrive\nWani's Club Level Up, Nashik`;
      const html = `<div style="font-family:Arial,sans-serif;background:#0a0a0a;padding:24px"><div style="max-width:560px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden"><div style="padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700">Wani's Club Level Up</div><div style="padding:22px;color:#e4e4e7"><h2 style="margin:0 0 10px 0;color:#fff;font-size:20px">Hi ${name}, your ${monthLabel} attendance</h2><p style="margin:0 0 8px 0">Present: <b>${r.present} day(s)</b></p><p style="margin:0 0 8px 0">Absent: <b>${r.absent} day(s)</b></p><p style="margin:0 0 8px 0">Attendance: <b>${r.attendance_percent}%</b></p>${r.batch ? `<p style="margin:0 0 8px 0">Batch: <b>${r.batch}</b></p>` : ""}<p style="margin:0;color:#a1a1aa;font-size:13px">Keep showing up — every session counts!</p></div></div></div>`;
      const res = await sendCustomEmail({ to: r.email, subject, html, text });
      if (res.ok) sent++;
      else failed++;
    }

    return NextResponse.json({ ok: true, sent, failed, total: rows.length, monthLabel });
  } catch (error) {
    console.error("Attendance report email error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
