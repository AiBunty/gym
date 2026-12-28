import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { email, otp } = await request.json();
    const result = await callAppsScript({ action: "verifyMemberOtp", email: String(email || ""), otp: String(otp || "") });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to reach auth service." }, { status: result.status });
    }
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Member OTP verify error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
