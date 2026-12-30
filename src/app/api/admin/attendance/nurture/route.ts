import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendCustomEmail } from "@/lib/email";
import { isWhatsAppConfigured, sendWhatsAppText } from "@/lib/whatsapp";
import { getRandomNurtureMotivation } from "@/lib/attendanceMessages";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const memberIds: string[] = Array.isArray(body.memberIds) ? body.memberIds.map(String) : [];
    if (!memberIds.length) return NextResponse.json({ ok: false, message: "Members are required." }, { status: 400 });
    const date = String(body.date || new Date().toISOString().slice(0, 10));

    const listRes = await callAppsScript({ action: "listAttendance", date, includeInactive: true });
    const allMembers = Array.isArray(listRes.data.members) ? (listRes.data.members as Record<string, unknown>[]) : [];
    const byId: Record<string, Record<string, unknown>> = {};
    for (const m of allMembers) byId[String(m.member_id)] = m;

    let emails = 0;
    let whatsapps = 0;
    await Promise.all(
      memberIds.map(async (memberId) => {
        const m = byId[memberId];
        if (!m) return;
        const msg = getRandomNurtureMotivation(String(m.full_name || ""));
        if (m.email) {
          const res = await sendCustomEmail({ to: String(m.email), subject: msg.subject, html: msg.html, text: msg.text });
          if (res.ok) emails++;
        }
        if (m.mobile && isWhatsAppConfigured()) {
          const res = await sendWhatsAppText(String(m.mobile), msg.whatsapp);
          if (res.ok) whatsapps++;
        }
      })
    );

    return NextResponse.json({ ok: true, emails, whatsapps, total: memberIds.length });
  } catch (error) {
    console.error("Attendance nurture error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
