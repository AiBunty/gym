import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { token, sheetName, rowIndex } = await request.json();
    const verification = verifyAdminToken(token);
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const normalizedSheetName = String(sheetName || "").trim();
    const normalizedRowIndex = Number(rowIndex);
    if (!normalizedSheetName || !Number.isFinite(normalizedRowIndex)) {
      return NextResponse.json({ ok: false, message: "Sheet name and row index required" }, { status: 400 });
    }
    const result = await callAppsScript({ action: "deleteUser", sheetName: normalizedSheetName, rowIndex: normalizedRowIndex });
    return NextResponse.json(result.data, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Delete user error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
