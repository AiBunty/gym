import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { addAdminUserTurso } from "@/lib/turso";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const email = String(body.email || "").trim().toLowerCase();
    if (!token) return NextResponse.json({ ok: false, message: "Token required" }, { status: 401 });
    const verification = verifyAdminToken(token);
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ ok: false, message: "A valid email is required" }, { status: 400 });
    }
    const result = await addAdminUserTurso(email);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("Add admin error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
