import { NextRequest, NextResponse } from "next/server";
import { sendSubmissionEmails } from "@/lib/email";
import { callAppsScript } from "@/lib/appsScript";
import { sendWhatsAppConfirmation } from "@/lib/notify";

interface TrialFormData {
  name: string;
  email: string;
  phone: string;
  age?: string;
  interests?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, phone, age, interests }: TrialFormData = body;
    if (!name?.trim() || !email?.trim() || !phone?.trim()) {
      return NextResponse.json({ ok: false, message: "Name, email, and phone are required" }, { status: 400 });
    }

    const result = await callAppsScript({
      action: "submitTrial",
      data: {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        age: age?.trim() || "",
        interests: interests?.trim() || "",
        submittedAt: new Date().toISOString(),
      },
    });
    if (!result.ok || !(result.data as { ok?: boolean })?.ok) {
      return NextResponse.json({ ok: false, message: String(result.data?.message || "Failed to submit trial form") }, { status: 502 });
    }

    let emailResult: unknown;
    try {
      emailResult = await sendSubmissionEmails({
        formType: "trial",
        submittedAt: new Date().toISOString(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        program: "",
        planName: "",
        planPrice: "",
        goal: "",
        age: age?.trim() || "",
        notes: interests?.trim() || "",
      });
    } catch (mailError) {
      emailResult = { ok: false, skipped: false, error: mailError instanceof Error ? mailError.message : "Email failed" };
    }

    let whatsapp = { ok: false, message: "skipped" };
    try {
      whatsapp = await sendWhatsAppConfirmation({ formType: "trial", name: name.trim(), phone: phone.trim() });
    } catch (waError) {
      console.error("Trial WhatsApp error:", waError);
    }

    return NextResponse.json({ ok: true, message: "Trial registration submitted successfully", email: emailResult, whatsapp });
  } catch (error) {
    console.error("Trial submission error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
