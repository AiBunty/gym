import { NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

function normalizeRegistrations(input: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(input)) return [];
  return input.map((item, index) => {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const rowIndexCandidate =
      Number(row.rowIndex) || Number(row.rowNumber) || Number(row.row) || Number(row.sheetRow) || Number(row.sheetRowIndex) || index + 2;
    return { ...row, rowIndex: Number.isFinite(rowIndexCandidate) ? rowIndexCandidate : index + 2 };
  });
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const token = String(payload?.token || "");
    const key = String(payload?.adminKey || "");
    const adminKey = process.env.ADMIN_PANEL_KEY;
    const tokenVerification = token ? verifyAdminToken(token) : { ok: false };
    const keyVerification = Boolean(adminKey && key === adminKey);
    if (!tokenVerification.ok && !keyVerification) {
      return NextResponse.json({ ok: false, message: "Invalid session or admin key." }, { status: 401 });
    }
    const result = await callAppsScript({ action: "getRegistrations" });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: String(result.data?.message || "Failed to fetch registrations.") }, { status: 502 });
    }
    const registrations = normalizeRegistrations(result.data.registrations);
    return NextResponse.json({ ok: true, data: { registrations } });
  } catch (error) {
    console.error("Reports error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Failed to fetch reports." }, { status: 500 });
  }
}
