import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { sendWhatsAppConfirmation } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const type = String(body.type || "").toLowerCase();
    const actionMap: Record<string, string> = {
      workout: "createWorkoutPurchase",
      nutrition: "createNutritionPurchase",
      combo: "createComboPurchase",
    };
    const action = actionMap[type];
    if (!action) {
      return NextResponse.json({ ok: false, message: "Invalid purchase type." }, { status: 400 });
    }
    const result = await callAppsScript({ action, ...body });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: String(result.data.message || "Purchase failed.") }, { status: result.status });
    }
    const data = result.data as Record<string, unknown>;
    if (data.ok === false || data.duplicate === true) {
      return NextResponse.json(data);
    }

    const member = ((body.member && typeof body.member === "object" ? body.member : {}) as Record<string, unknown>);
    const name = String(member.fullName ?? member.name ?? "").trim();
    const email = String(member.email ?? "").trim();
    const phone = String(member.mobile ?? member.phone ?? "").trim();

    let planName = String(body.planName || body.packageId || "");
    try {
      const pkgs = await callAppsScript({ action: "getPackages" });
      const list = Array.isArray(pkgs.data.packages) ? (pkgs.data.packages as Record<string, unknown>[]) : [];
      const pkg = list.find((p) => String(p.package_id) === String(body.packageId));
      if (pkg) planName = String(pkg.package_name || planName);
    } catch {
      // keep fallback name
    }

    const amount = String(data.amount ?? data.comboAmount ?? "");
    const expiry = String(data.workoutExpiryDate || data.expiryDate || data.nutritionExpiryDate || "");
    const invoiceNumber = String(data.invoiceNumber || "");

    let emailResult: unknown = { ok: false, skipped: true };
    try {
      emailResult = await sendSubmissionEmails({
        formType: "purchase",
        submittedAt: new Date().toISOString(),
        name,
        email,
        phone,
        program: "Membership Purchase",
        planName,
        planPrice: amount,
        goal: String(member.fitnessGoal ?? ""),
        startDate: String(data.startDate || ""),
        endDate: expiry,
        notes: invoiceNumber ? `Invoice: ${invoiceNumber}` : "",
      });
    } catch (mailError) {
      console.error("Purchase email error:", mailError);
    }

    let whatsapp = { ok: false, message: "skipped" };
    try {
      whatsapp = await sendWhatsAppConfirmation({
        formType: "purchase",
        name,
        phone,
        planName,
        planPrice: amount,
        expiry,
        reference: invoiceNumber,
      });
    } catch (waError) {
      console.error("Purchase WhatsApp error:", waError);
    }

    return NextResponse.json({ ...data, email: emailResult, whatsapp });
  } catch (error) {
    console.error("Purchase error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
