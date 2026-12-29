import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { buildSimplePdfBuffer } from "@/lib/simplePdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const token = String(formData.get("token") || "");
    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }

    const payloadRaw = formData.get("payload");
    if (typeof payloadRaw !== "string") {
      return NextResponse.json({ ok: false, message: "Missing admission payload." }, { status: 400 });
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(payloadRaw) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, message: "Invalid admission payload." }, { status: 400 });
    }

    const photoEntry = formData.get("photo");
    const documentEntry = formData.get("document");

    const toFileInfo = async (
      entry: FormDataEntryValue | null,
      label: string,
      allowedPrefix: string
    ): Promise<{ filename: string; content: Buffer; contentType: string } | null | { error: string }> => {
      if (!entry || typeof entry === "string") return null;
      const file = entry as File;
      if (!file.size) return null;
      if (file.size > MAX_FILE_BYTES) return { error: `${label} must be under 3 MB.` };
      if (allowedPrefix && file.type && !file.type.startsWith(allowedPrefix) && file.type !== "application/pdf") {
        return { error: `${label} has an unsupported file type.` };
      }
      const content = Buffer.from(await file.arrayBuffer());
      return { filename: file.name || `${label.replace(/\s+/g, "-").toLowerCase()}`, content, contentType: file.type || "application/octet-stream" };
    };

    const photo = await toFileInfo(photoEntry, "Photo", "image/");
    if (photo && "error" in photo) return NextResponse.json({ ok: false, message: photo.error }, { status: 400 });
    const document = await toFileInfo(documentEntry, "Document", "");
    if (document && "error" in document) return NextResponse.json({ ok: false, message: document.error }, { status: 400 });

    const result = await callAppsScript({ action: "createAdmission", ...payload });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to save admission." }, { status: 502 });
    }
    if (!result.data.ok) {
      return NextResponse.json({ ok: false, message: String(result.data.message || "Unable to save admission.") }, { status: 400 });
    }

    const data = result.data as Record<string, unknown>;
    const plan = (payload.plan ?? {}) as Record<string, unknown>;
    const sub = (data.subscription ?? {}) as Record<string, unknown>;
    const admissionId = String(data.admissionId || "");
    const memberId = String(data.memberId || "");

    const pdfLines = [
      `Admission ID: ${admissionId}`,
      `Member ID: ${memberId}`,
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      "",
      "MEMBER DETAILS",
      `Full Name: ${payload.fullName || ""}`,
      `Mobile: ${payload.mobile || ""}`,
      `Email: ${payload.email || "-"}`,
      `Date of Birth: ${payload.dob || "-"}`,
      `Gender: ${payload.gender || "-"}`,
      `Address: ${payload.address || "-"}`,
      `Fitness Goal: ${payload.fitnessGoal || "-"}`,
      `Joining Date: ${payload.joiningDate || "-"}`,
      "",
      "EMERGENCY CONTACT",
      `Name: ${payload.emergencyContactName || ""}`,
      `Phone: ${payload.emergencyContactPhone || ""}`,
      `Relation: ${payload.emergencyContactRelation || "-"}`,
      "",
      "HEALTH / ALLERGY INFORMATION",
      String(payload.healthInfo || "None provided"),
      "",
      "MEMBERSHIP PLAN",
      `Plan: ${sub.planName || plan.planName || "Not selected"}`,
      `Start Date: ${sub.startDate || plan.startDate || "-"}`,
      `Expiry Date: ${sub.expiryDate || "-"}`,
      `Fee: Rs ${plan.feeAmount ?? sub.feeAmount ?? "-"}`,
      `Amount Paid: Rs ${plan.amountPaid ?? sub.amountPaid ?? "-"}`,
      `Payment Method: ${plan.paymentMethod || "-"}`,
      "",
      "AGREED CONDITIONS / LIABILITY WAIVER",
      `Accepted: ${payload.liabilityAccepted === true || String(payload.liabilityAccepted) === "true" ? "YES - I AGREE" : "NO"}`,
      `Accepted At: ${payload.liabilityAcceptedAt ? new Date(String(payload.liabilityAcceptedAt)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : new Date().toISOString()}`,
      "1. Participation in workouts and activities is completely voluntary.",
      "2. Wani's Club Level Up is not liable for any injury, health issue or loss arising during training, unless caused by gross negligence.",
      "3. The member agrees to follow trainer instructions and complete warm-up/cool-down routines.",
      "4. The member agrees to disclose relevant health conditions, injuries and allergies.",
      "5. The member agrees to follow the club rules, etiquette and batch timings.",
      "6. Membership fees are period-based, non-transferable and non-refundable subject to applicable law.",
      "7. Emergency contact details provided are correct and may be used in case of an emergency.",
    ];

    const pdfBuffer = buildSimplePdfBuffer("Wani's Club Level Up - Member Admission Form", pdfLines);
    const attachments: { filename: string; content: Buffer; contentType: string }[] = [
      { filename: `admission-${memberId || admissionId}.pdf`, content: pdfBuffer, contentType: "application/pdf" },
    ];
    if (photo && !("error" in photo)) attachments.push(photo);
    if (document && !("error" in document)) attachments.push(document);

    let emailSent = false;
    try {
      const emailResult = await sendSubmissionEmails({
        formType: "admission",
        submittedAt: new Date().toISOString(),
        name: String(payload.fullName || ""),
        email: String(payload.email || ""),
        phone: String(payload.mobile || ""),
        program: "Membership Admission",
        planName: String(sub.planName || plan.planName || "Not selected"),
        planPrice: String(plan.feeAmount || sub.feeAmount || "Not specified"),
        goal: String(payload.fitnessGoal || "Not specified"),
        startDate: String(sub.startDate || plan.startDate || ""),
        endDate: String(sub.expiryDate || ""),
        notes: `Emergency contact: ${payload.emergencyContactName || ""} (${payload.emergencyContactPhone || ""})`,
        attachments,
      });
      emailSent = Boolean(emailResult && emailResult.ok && !("skipped" in emailResult && emailResult.skipped));
    } catch (mailError) {
      console.error("Admission email error:", mailError);
    }

    return NextResponse.json({
      ok: true,
      admissionId,
      memberId,
      subscription: data.subscription || null,
      emailSent,
    });
  } catch (error) {
    console.error("Admission error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
