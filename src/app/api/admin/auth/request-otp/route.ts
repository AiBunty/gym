import { NextRequest, NextResponse } from "next/server";
import { requestAdminOtpCore } from "@/lib/turso";
import { sendOtpEmail } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return NextResponse.json({ ok: false, message: "A valid email is required." }, { status: 400 });
    }
    const core = await requestAdminOtpCore(normalized);
    if (!core.ok || !core.otp) {
      return NextResponse.json({ ok: false, message: core.message || "Unable to send OTP." }, { status: 401 });
    }
    try {
      await sendOtpEmail(normalized, core.otp, "Admin Login");
    } catch (mailError) {
      console.error("Admin OTP email error:", mailError);
      return NextResponse.json({ ok: false, message: "Unable to send OTP email. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, message: "OTP sent to your email. It expires in 5 minutes." });
  } catch (error) {
    console.error("Request OTP error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
