import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { buildAdmissionFormPdf } from "@/lib/admissionPdf";
import { workoutRules, nutritionRules, etiquetteRules } from "@/lib/admissionTerms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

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
    // fallback
  }
  return fallback;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const admissionId = String(body.admissionId || "").trim();
    const memberIdInput = String(body.memberId || "").trim();
    if (!admissionId && !memberIdInput) {
      return NextResponse.json({ ok: false, message: "Admission ID or Member ID is required." }, { status: 400 });
    }

    const dataRes = await callAppsScript({ action: "getAdmission", admissionId: admissionId || undefined, memberId: memberIdInput || undefined });
    if (!dataRes.ok || !(dataRes.data as { ok?: boolean })?.ok) {
      return NextResponse.json({ ok: false, message: String(dataRes.data?.message || "Admission not found.") }, { status: 404 });
    }
    const admission = (dataRes.data.admission || {}) as Row;
    const member = (dataRes.data.member || {}) as Row;
    const subscription = (dataRes.data.subscription || null) as Row | null;
    const memberId = str(admission.member_id || member.member_id);
    const admissionIdFinal = str(admission.admission_id);

    let photo: { content: Buffer; contentType: string } | null = null;
    try {
      const photoRes = await callAppsScript({ action: "getMemberPhoto", memberId });
      const p = photoRes.data.photo as Row | undefined;
      if (photoRes.ok && photoRes.data.ok && p?.base64) {
        photo = { content: Buffer.from(String(p.base64), "base64"), contentType: str(p.contentType || "image/jpeg") };
      }
    } catch {
      photo = null;
    }

    const [workout, nutrition, etiquette] = await Promise.all([
      loadPublishedRules("workout", workoutRules),
      loadPublishedRules("nutrition", nutritionRules),
      loadPublishedRules("etiquette", etiquetteRules),
    ]);

    const payload: Row = {
      fullName: str(admission.full_name || member.full_name),
      mobile: str(admission.mobile || member.mobile),
      email: str(admission.email || member.email),
      dob: str(admission.dob),
      gender: str(admission.gender),
      address: str(admission.address),
      fitnessGoal: str(admission.fitness_goal || member.fitness_goal),
      joiningDate: str(admission.joining_date || member.joining_date),
      batch: str(admission.batch || member.batch),
      emergencyContactName: str(admission.emergency_contact_name),
      emergencyContactPhone: str(admission.emergency_contact_phone),
      emergencyContactRelation: str(admission.emergency_contact_relation),
      healthInfo: str(admission.health_info),
      liabilityAccepted: str(admission.liability_accepted) || "true",
      admissionDate: str(admission.admission_date),
      plan: subscription
        ? {
            planName: str(subscription.plan_name),
            startDate: str(subscription.start_date),
            feeAmount: subscription.fee_amount,
            amountPaid: subscription.amount_paid,
            paymentMethod: str(subscription.payment_method),
          }
        : null,
    };

    const acceptedAt = str(admission.liability_accepted_at || admission.created_at);
    const pdf = await buildAdmissionFormPdf({
      payload,
      subscription: subscription || null,
      admissionId: admissionIdFinal,
      memberId,
      acceptedAt,
      rules: { workout, nutrition, etiquette },
      photo,
    });

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="admission-${memberId || admissionIdFinal}.pdf"`,
      },
    });
  } catch (error) {
    console.error("Admission PDF download error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
