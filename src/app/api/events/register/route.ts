import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const slug = String(body.slug || "").trim();
    const fullName = String(body.fullName ?? body.name ?? "").trim();
    const mobile = String(body.mobile ?? body.phone ?? "").trim();
    const email = String(body.email || "").trim();
    const quantity = Math.max(1, Number(body.quantity || 1));
    const paymentReference = String(body.paymentReference || body.utr || "").trim();
    const paymentNote = String(body.paymentNote || body.note || "").trim();

    if (!slug) return NextResponse.json({ ok: false, message: "Event is required." }, { status: 400 });
    if (!fullName) return NextResponse.json({ ok: false, message: "Full name is required." }, { status: 400 });
    if (!mobile) return NextResponse.json({ ok: false, message: "Mobile number is required." }, { status: 400 });
    if (!paymentReference) return NextResponse.json({ ok: false, message: "UPI transaction / UTR reference is required." }, { status: 400 });

    const result = await callAppsScript({
      action: "registerForEvent",
      slug,
      fullName,
      mobile,
      email,
      quantity,
      paymentReference,
      paymentNote,
    });
    if (!result.ok) return NextResponse.json({ ok: false, message: "Unable to register." }, { status: 502 });
    return NextResponse.json(result.data, { status: result.data.ok ? 200 : 400 });
  } catch (error) {
    console.error("Event register error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
