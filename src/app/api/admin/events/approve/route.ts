import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { sendWhatsAppConfirmation } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const registrationId = String(body.registrationId || "").trim();
    const reviewedBy = String(body.reviewedBy || verification.payload.username || "admin");
    if (!registrationId) return NextResponse.json({ ok: false, message: "Registration ID is required." }, { status: 400 });

    const result = await callAppsScript({ action: "approveEventRegistration", registrationId, reviewedBy });
    if (!result.ok || !(result.data as { ok?: boolean })?.ok) {
      return NextResponse.json({ ok: false, message: String(result.data?.message || "Unable to approve registration.") }, { status: result.status || 400 });
    }

    const registration = (result.data.registration || {}) as Record<string, unknown>;
    const event = (result.data.event || {}) as Record<string, unknown>;
    const name = String(registration.full_name || "");
    const email = String(registration.email || "");
    const phone = String(registration.mobile || "");
    const eventTitle = String(event.title || "Event");
    const eventDateTime = `${String(event.event_date || "")} ${String(event.event_time || "")}`.trim();
    const amount = String(registration.amount || "");

    let emailResult: unknown = { ok: false, skipped: true };
    try {
      emailResult = await sendSubmissionEmails({
        formType: "event",
        submittedAt: new Date().toISOString(),
        name,
        email,
        phone,
        program: "Event",
        planName: eventTitle,
        planPrice: amount,
        goal: "",
        startDate: eventDateTime,
        notes: `Venue: ${String(event.venue || "")} | Registration: ${registrationId}`,
      });
    } catch (mailError) {
      console.error("Event email error:", mailError);
    }

    let whatsapp = { ok: false, message: "skipped" };
    try {
      whatsapp = await sendWhatsAppConfirmation({
        formType: "event",
        name,
        phone,
        planName: eventTitle,
        planPrice: amount,
        expiry: eventDateTime,
        reference: registrationId,
      });
    } catch (waError) {
      console.error("Event WhatsApp error:", waError);
    }

    return NextResponse.json({ ...result.data, email: emailResult, whatsapp });
  } catch (error) {
    console.error("Event approve error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
