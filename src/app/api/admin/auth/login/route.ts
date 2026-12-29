import { NextRequest, NextResponse } from "next/server";
import { createAdminToken } from "@/lib/adminAuth";
import { validateAdminCredentialsTurso } from "@/lib/turso";

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json();
    if (!username || !password) {
      return NextResponse.json({ ok: false, message: "Username and password required" }, { status: 400 });
    }
    const valid = await validateAdminCredentialsTurso(String(username), String(password));
    if (!valid) {
      return NextResponse.json({ ok: false, message: "Invalid credentials" }, { status: 401 });
    }
    const token = createAdminToken(String(username));
    return NextResponse.json({ ok: true, message: "Login successful", token });
  } catch (error) {
    console.error("Admin login error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
