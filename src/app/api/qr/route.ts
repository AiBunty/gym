import { NextRequest } from "next/server";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const text = String(request.nextUrl.searchParams.get("text") || "").trim();
    const size = Math.min(1024, Math.max(120, Number(request.nextUrl.searchParams.get("size") || 320)));
    if (!text) {
      return new Response(JSON.stringify({ ok: false, message: "text query param required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const buffer = await QRCode.toBuffer(text, {
      type: "png",
      width: size,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
    });
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, message: error instanceof Error ? error.message : "QR error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
