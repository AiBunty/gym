import { NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const verification = verifyAdminToken(String(payload?.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const result = await callAppsScript({ action: "initializeLapTabs" });
    return NextResponse.json(result.data, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Init LAP tabs error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Initialization failed" }, { status: 500 });
  }
}
