import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export async function POST(request: NextRequest) {
  try {
    const { sessionToken, memberAction, payload } = await request.json();
    if (memberAction === "shakeRequest") {
      // Verify session server-side before creating a request for the member.
      const dash = await callAppsScript({ action: "getMemberDashboard", sessionToken });
      if (!dash.ok || !dash.data.ok) {
        return NextResponse.json({ ok: false, message: "Invalid session." }, { status: 401 });
      }
      const member = dash.data.member as { member_id?: string } | undefined;
      const result = await callAppsScript({
        action: "createShakeRequest",
        memberId: member?.member_id,
        subscriptionId: payload?.subscriptionId,
        quantity: payload?.quantity || 1,
        idempotencyKey: payload?.idempotencyKey,
      });
      return NextResponse.json(result.data);
    }
    const result = await callAppsScript({ action: "getMemberDashboard", sessionToken });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to load dashboard." }, { status: 502 });
    }
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Member dashboard error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
