import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { buildSimplePdfBuffer } from "@/lib/simplePdf";
import { buildWhatsAppConfirmationMessage, sendWhatsAppAdmissionPdf } from "@/lib/notify";
import {
  memberDeclaration,
  assumptionOfRisk,
  emergencyConsent,
  healthDeclaration,
  feeRules,
  workoutRules,
  nutritionRules,
  etiquetteRules,
  nutritionDisclaimer,
  mediaConsent,
  governingLaw,
  acknowledgement,
} from "@/lib/admissionTerms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

async function loadPublishedRules(policyType: string, fallback: string[]): Promise<string[]> {
  try {
    const res = await callAppsScript({ action: "getPublishedPolicy", policyType });
    const data = res.data as { ok?: boolean; policy?: { content_json?: string } };
    if (data?.ok && data.policy?.content_json) {
      const raw = data.policy.content_json;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
        if (typeof parsed === "string") return parsed.split("\n").map((s) => s.trim()).filter(Boolean);
      } catch {
        return raw.split("\n").map((s) => s.trim()).filter(Boolean);
      }
    }
  } catch {
    // fall through to fallback
  }
  return fallback;
}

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
    const accepted = payload.liabilityAccepted === true || String(payload.liabilityAccepted) === "true";
    const acceptedAt = payload.liabilityAcceptedAt
      ? new Date(String(payload.liabilityAcceptedAt)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
      : new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    const [workoutPublished, nutritionPublished, etiquettePublished] = await Promise.all([
      loadPublishedRules("workout", workoutRules),
      loadPublishedRules("nutrition", nutritionRules),
      loadPublishedRules("etiquette", etiquetteRules),
    ]);

    const pdfLines: string[] = [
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
      "MEMBER DECLARATION",
      ...memberDeclaration,
      "",
      "ASSUMPTION OF RISK & LIABILITY WAIVER",
      ...assumptionOfRisk,
      "",
      "EMERGENCY CONTACT CONSENT",
      ...emergencyConsent,
      "",
      "HEALTH DECLARATION",
      ...healthDeclaration,
      "",
      "MEMBERSHIP FEES & PAYMENT RULES",
      ...feeRules,
      "",
      "WORKOUT MEMBERSHIP RULES",
      ...workoutPublished,
      "",
      "NUTRITION SUBSCRIPTION RULES",
      ...nutritionPublished,
      "",
      "NUTRITION DISCLAIMER",
      ...nutritionDisclaimer,
      "",
      "GYM ETIQUETTE",
      ...etiquettePublished,
      "",
      "MEDIA CONSENT",
      ...mediaConsent,
      "",
      "GOVERNING LAW & JURISDICTION",
      ...governingLaw,
      "",
      "ACKNOWLEDGEMENT",
      ...acknowledgement,
      `Status: ${accepted ? "YES - I AGREE" : "NO"}`,
      `Accepted At: ${acceptedAt}`,
      "",
      "SIGNATURES",
      `Member Name: ${payload.fullName || ""}`,
      "Member Signature: ______________________________    Date: ____________",
      "Guardian Signature (if member is a minor): ______________________________",
      "Club Staff / Authorised Signatory: ______________________________    Date: ____________",
      "",
      "This document is a record of the member's admission and agreement to the club rules, fee rules and liability terms. It is recommended that the club obtains independent legal review of this template.",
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

    let whatsappSent = false;
    try {
      const waCaption = buildWhatsAppConfirmationMessage({
        formType: "admission",
        name: String(payload.fullName || ""),
        phone: String(payload.mobile || ""),
        planName: String(sub.planName || plan.planName || "Not selected"),
        expiry: String(sub.expiryDate || ""),
        reference: memberId,
      });
      const waRes = await sendWhatsAppAdmissionPdf(
        String(payload.mobile || ""),
        pdfBuffer,
        `admission-${memberId || admissionId}.pdf`,
        waCaption
      );
      whatsappSent = waRes.ok;
    } catch (waError) {
      console.error("Admission WhatsApp error:", waError);
    }

    return NextResponse.json({
      ok: true,
      admissionId,
      memberId,
      subscription: data.subscription || null,
      emailSent,
      whatsappSent,
    });
  } catch (error) {
    console.error("Admission error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
