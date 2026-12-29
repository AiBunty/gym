import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const rowIndex = Number(body.rowIndex);
    const paidStatus = String(body.paidStatus || "UNPAID").toUpperCase() === "PAID" ? "PAID" : "UNPAID";
    if (!Number.isFinite(rowIndex) || rowIndex < 2) {
      return NextResponse.json({ ok: false, message: "Valid row index is required." }, { status: 400 });
    }
    const result = await callAppsScript({ action: "updatePaymentStatus", rowIndex, paidStatus });
    return NextResponse.json(result.data, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Payment status error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
