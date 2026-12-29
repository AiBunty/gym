import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();
    const verification = verifyAdminToken(token);
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const result = await callAppsScript({ action: "getPersonalTrainingUsers" });
    return NextResponse.json(result.data, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("PT users error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
