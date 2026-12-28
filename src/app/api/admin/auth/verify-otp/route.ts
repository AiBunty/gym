import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";
import { createAdminToken } from "@/lib/adminAuth";

export async function POST(request: NextRequest) {
  try {
    const { email, otp } = await request.json();
    const normalized = String(email || "").trim().toLowerCase();
    const code = String(otp || "").trim();

    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return NextResponse.json({ ok: false, message: "A valid email is required." }, { status: 400 });
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ ok: false, message: "Enter the 6-digit OTP." }, { status: 400 });
    }

    const result = await callAppsScript({
      action: "verifyAdminOtp",
      username: normalized,
      otp: code,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, message: String(result.data.message || "Unable to reach auth service.") },
        { status: result.status }
      );
    }

    if (!result.data.ok) {
      return NextResponse.json(
        { ok: false, message: String(result.data.message || "Invalid or expired OTP.") },
        { status: 401 }
      );
    }

    const token = createAdminToken(normalized);
    return NextResponse.json({ ok: true, message: "Login successful", token });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
