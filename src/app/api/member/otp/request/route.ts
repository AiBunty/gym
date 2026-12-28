import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    const result = await callAppsScript({ action: "requestMemberOtp", email: String(email || "") });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to reach auth service." }, { status: result.status });
    }
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Member OTP request error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
