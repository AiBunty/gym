import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { setAdminCredentialsTurso } from "@/lib/turso";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!token) return NextResponse.json({ ok: false, message: "Token required" }, { status: 401 });
    const verification = verifyAdminToken(token);
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    if (!username) return NextResponse.json({ ok: false, message: "Username is required" }, { status: 400 });
    if (password.length < 6) return NextResponse.json({ ok: false, message: "Password must be at least 6 characters" }, { status: 400 });
    const result = await setAdminCredentialsTurso(username, password);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("Set credentials error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
