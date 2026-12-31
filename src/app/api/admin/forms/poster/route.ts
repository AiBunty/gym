import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { buildQrPosterPdf } from "@/lib/qrPosterPdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FORMS: Record<string, { path: string; title: string; subtitle: string }> = {
  admission: {
    path: "/admission",
    title: "NEW MEMBER ADMISSION FORM",
    subtitle: "Scan the QR code to fill your membership admission form, upload your photo and receive your Member ID & QR.",
  },
  enquiry: {
    path: "/enquiry",
    title: "NEW ENQUIRY FORM",
    subtitle: "Scan the QR code to send us your enquiry. Our team will contact you shortly.",
  },
  event: {
    path: "/events/31st-night-party",
    title: "EVENT REGISTRATION",
    subtitle: "Scan the QR code to view the event and register with UPI payment.",
  },
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const type = String(body.type || "admission").toLowerCase();
    const form = FORMS[type];
    if (!form) return NextResponse.json({ ok: false, message: "Unknown form type." }, { status: 400 });
    const base = String(body.baseUrl || process.env.NEXT_PUBLIC_SITE_URL || "https://clublevelup.vercel.app").replace(/\/+$/, "");
    const path = type === "event" && body.slug ? `/events/${String(body.slug)}` : form.path;
    const url = `${base}${path}`;
    const pdf = await buildQrPosterPdf({
      title: form.title,
      subtitle: form.subtitle,
      url,
      size: String(body.size || "A4").toUpperCase() === "A5" ? "A5" : "A4",
    });
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${type}-form-poster.pdf"`,
      },
    });
  } catch (error) {
    console.error("QR poster error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
