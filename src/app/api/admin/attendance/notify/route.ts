import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { isWhatsAppConfigured, sendWhatsAppText } from "@/lib/whatsapp";
import { getRandomAbsentMotivation } from "@/lib/attendanceMessages";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    if (!isWhatsAppConfigured()) {
      return NextResponse.json({ ok: false, configured: false, message: "WhatsApp API is not configured." }, { status: 400 });
    }
    const date = String(body.date || "").trim();
    const type = String(body.type || "").toUpperCase();
    const memberIds: string[] = Array.isArray(body.memberIds) ? body.memberIds.map(String) : [];
    const customMessage = String(body.customMessage || "").trim();
    if (!date || !memberIds.length) return NextResponse.json({ ok: false, message: "Date and members are required." }, { status: 400 });
    if (type !== "PRESENT" && type !== "ABSENT") return NextResponse.json({ ok: false, message: "Type must be PRESENT or ABSENT." }, { status: 400 });

    const listRes = await callAppsScript({ action: "listAttendance", date, includeInactive: true });
    const allMembers = Array.isArray(listRes.data.members) ? (listRes.data.members as Record<string, unknown>[]) : [];
    const byId: Record<string, Record<string, unknown>> = {};
    for (const m of allMembers) byId[String(m.member_id)] = m;

    const results: { memberId: string; ok: boolean; message: string }[] = [];
    for (const memberId of memberIds) {
      const m = byId[memberId];
      if (!m) {
        results.push({ memberId, ok: false, message: "Member not found." });
        continue;
      }
      const name = String(m.full_name || "");
      const text = customMessage
        ? customMessage.replace(/\{name\}/g, name).replace(/\{date\}/g, date)
        : type === "ABSENT"
          ? getRandomAbsentMotivation(name, date).whatsapp
          : `Hi ${name}, your attendance for ${date} at Wani's Club Level Up is marked PRESENT. Keep it up!`;
      const phone = String(m.mobile || "");
      if (!phone) {
        results.push({ memberId, ok: false, message: "No mobile number." });
        continue;
      }
      const res = await sendWhatsAppText(phone, text);
      results.push({ memberId, ok: res.ok, message: res.message });
    }
    const sent = results.filter((r) => r.ok).length;
    return NextResponse.json({ ok: true, sent, total: memberIds.length, results });
  } catch (error) {
    console.error("Attendance notify error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
