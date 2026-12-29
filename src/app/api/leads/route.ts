import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { sendWhatsAppConfirmation } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const fullName = String(body.fullName ?? body.name ?? "").trim();
    const mobile = String(body.mobile ?? body.phone ?? "").trim();
    const email = String(body.email ?? "").trim();
    const goal = String(body.goal ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!fullName) {
      return NextResponse.json({ ok: false, message: "Name is required." }, { status: 400 });
    }
    if (!mobile && !email) {
      return NextResponse.json({ ok: false, message: "Mobile number or email is required." }, { status: 400 });
    }

    const result = await callAppsScript({
      action: "createLead",
      fullName,
      mobile,
      email,
      goal,
      message,
      source: "Website Enquiry",
    });

    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to save enquiry." }, { status: 502 });
    }
    if (!result.data.ok) {
      return NextResponse.json({ ok: false, message: String(result.data.message || "Unable to save enquiry.") }, { status: 400 });
    }

    // Notify configured admin emails (non-blocking failure).
    const isDuplicate = Boolean((result.data as { duplicate?: boolean }).duplicate);
    let whatsapp = { ok: false, message: "skipped (duplicate lead)" };
    if (!isDuplicate) {
      try {
        await sendSubmissionEmails({
          formType: "lead",
          submittedAt: new Date().toISOString(),
          name: fullName,
          email,
          phone: mobile,
          program: "Website Enquiry",
          planName: "Not specified",
          planPrice: "Not specified",
          goal,
          notes: message,
        });
      } catch (mailError) {
        console.error("Lead email error:", mailError);
      }
      try {
        whatsapp = await sendWhatsAppConfirmation({ formType: "lead", name: fullName, phone: mobile });
      } catch (waError) {
        console.error("Lead WhatsApp error:", waError);
      }
    }

    return NextResponse.json({ ok: true, leadId: result.data.leadId, message: "Thank you! Our team will contact you shortly.", whatsapp });
  } catch (error) {
    console.error("Lead creation error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
