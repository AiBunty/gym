import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { getWhatsAppStatus } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();
    const verification = verifyAdminToken(String(token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const status = await getWhatsAppStatus();
    return NextResponse.json(status);
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
