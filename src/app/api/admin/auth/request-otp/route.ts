import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    const normalized = String(email || "").trim().toLowerCase();

    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return NextResponse.json({ ok: false, message: "A valid email is required." }, { status: 400 });
    }

    const result = await callAppsScript({ action: "requestAdminOtp", username: normalized });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, message: String(result.data.message || "Unable to reach auth service.") },
        { status: result.status }
      );
    }

    if (!result.data.ok) {
      return NextResponse.json(
        { ok: false, message: String(result.data.message || "Unable to send OTP.") },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: true, message: String(result.data.message || "OTP sent.") });
  } catch (error) {
    console.error("Request OTP error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
