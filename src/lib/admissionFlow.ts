import { callAppsScript } from "@/lib/appsScript";
import { sendCustomEmail, sendSubmissionEmails } from "@/lib/email";
import { buildRenewalEmail } from "@/lib/subscriptionMessages";
import { buildSimplePdfBuffer } from "@/lib/simplePdf";
import { buildAdmissionFormPdf } from "@/lib/admissionPdf";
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

const MAX_FILE_BYTES = 3 * 1024 * 1024;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

type Payload = Record<string, unknown>;
type Attachment = { filename: string; content: Buffer; contentType: string };

async function parseFile(entry: FormDataEntryValue | null, label: string, requireImage: boolean) {
  if (!entry || typeof entry === "string") return null;
  const file = entry as File;
  if (!file.size) return null;
  if (file.size > MAX_FILE_BYTES) return { error: `${label} must be under 3 MB.` } as const;
  if (requireImage && file.type && !file.type.startsWith("image/")) return { error: `${label} must be an image.` } as const;
  const content = Buffer.from(await file.arrayBuffer());
  return {
    filename: file.name || `${label.replace(/\s+/g, "-").toLowerCase()}`,
    content,
    contentType: file.type || "application/octet-stream",
  };
}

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
    // fall through
  }
  return fallback;
}

export async function processAdmissionSubmission(
  payload: Payload,
  photoEntry: FormDataEntryValue | null,
  documentEntry: FormDataEntryValue | null
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const photo = await parseFile(photoEntry, "Photo", true);
  if (photo && "error" in photo) return { ok: false, status: 400, data: { ok: false, message: photo.error } };
  if (!photo) return { ok: false, status: 400, data: { ok: false, message: "Member photo is required." } };
  const document = await parseFile(documentEntry, "Document", false);
  if (document && "error" in document) return { ok: false, status: 400, data: { ok: false, message: document.error } };

  const result = await callAppsScript({ action: "createAdmission", ...payload });
  if (!result.ok) return { ok: false, status: 502, data: { ok: false, message: "Unable to save admission." } };
  if (!result.data.ok) {
    return { ok: false, status: 400, data: { ok: false, message: String(result.data.message || "Unable to save admission.") } };
  }

  const data = result.data as Payload;
  const plan = (payload.plan ?? {}) as Payload;
  const sub = (data.subscription ?? {}) as Payload;
  const admissionId = String(data.admissionId || "");
  const memberId = String(data.memberId || "");
  const accepted = payload.liabilityAccepted === true || String(payload.liabilityAccepted) === "true";
  const acceptedAt = payload.liabilityAcceptedAt
    ? new Date(String(payload.liabilityAcceptedAt)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  // Store member photo (for admin preview/re-upload/records).
  if (photo && !("error" in photo) && memberId) {
    try {
      await callAppsScript({
        action: "saveMemberPhoto",
        memberId,
        filename: photo.filename,
        contentType: photo.contentType,
        base64: photo.content.toString("base64"),
      });
    } catch {
      // non-blocking
    }
  }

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

  const pdfBuffer = await buildAdmissionFormPdf({
    payload,
    subscription: sub,
    admissionId,
    memberId,
    acceptedAt,
    rules: { workout: workoutPublished, nutrition: nutritionPublished, etiquette: etiquettePublished },
    photo: photo && !("error" in photo) ? { content: photo.content, contentType: photo.contentType } : null,
  });
  const attachments: Attachment[] = [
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

  let feesDueSent = false;
  const subPayment = str(sub.paymentStatus || sub.payment_status).toUpperCase();
  const subOutstanding = Number(sub.outstanding ?? Math.max(0, Number(sub.feeAmount ?? plan.feeAmount ?? 0) - Number(sub.amountPaid ?? plan.amountPaid ?? 0)));
  const memberEmail = str(payload.email);
  if (subPayment !== "PAID" && subOutstanding > 0 && memberEmail) {
    try {
      const due = buildRenewalEmail({
        type: "fees_due",
        to: memberEmail,
        memberName: str(payload.fullName),
        planName: str(sub.planName || plan.planName || "Membership"),
        startDate: str(sub.startDate || plan.startDate || ""),
        expiryDate: str(sub.expiryDate || ""),
        feeAmount: Number(sub.feeAmount ?? plan.feeAmount ?? 0),
        amountPaid: Number(sub.amountPaid ?? plan.amountPaid ?? 0),
        outstanding: subOutstanding,
        dueDate: str(payload.joiningDate || ""),
      });
      const res = await sendCustomEmail({ to: memberEmail, subject: due.subject, html: due.html, text: due.text });
      feesDueSent = res.ok;
    } catch {
      feesDueSent = false;
    }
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

  return {
    ok: true,
    status: 200,
    data: {
      ok: true,
      admissionId,
      memberId,
      subscription: data.subscription || null,
      emailSent,
      feesDueSent,
      whatsappSent,
    },
  };
}
