import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { processAdmissionSubmission } from "@/lib/admissionFlow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const result = await processAdmissionSubmission(payload, formData.get("photo"), formData.get("document"));
    return NextResponse.json(result.data, { status: result.status });
  } catch (error) {
    console.error("Admission error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
