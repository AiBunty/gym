import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { buildSimplePdfBuffer } from "@/lib/simplePdf";
import { isWhatsAppConfigured, sendWhatsAppDocument, sendWhatsAppText } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });

    if (!isWhatsAppConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          configured: false,
          message: "WhatsApp API is not configured. Set EVOLUTION_API_URL, EVOLUTION_API_KEY and EVOLUTION_INSTANCE.",
        },
        { status: 400 }
      );
    }

    const phone = String(body.phone || "").trim();
    const message = String(body.message || "").trim();
    const invoiceId = String(body.invoiceId || "").trim();
    if (!phone) return NextResponse.json({ ok: false, message: "Phone number is required." }, { status: 400 });

    if (invoiceId) {
      const invResult = await callAppsScript({ action: "getInvoice", invoiceId });
      if (!invResult.ok || !(invResult.data as { ok?: boolean })?.ok) {
        return NextResponse.json({ ok: false, message: "Invoice not found." }, { status: 404 });
      }
      const invoice = (invResult.data.invoice || {}) as Record<string, unknown>;
      const items = Array.isArray(invResult.data.items) ? (invResult.data.items as Record<string, unknown>[]) : [];
      const member = (invResult.data.member || {}) as Record<string, unknown>;
      const lines: string[] = [
        `Invoice: ${invoice.invoice_number || invoice.invoice_id || ""}`,
        `Date: ${invoice.invoice_date || ""}`,
        `Due Date: ${invoice.due_date || ""}`,
        "",
        "BILLED TO",
        `Name: ${member.full_name || ""}`,
        `Mobile: ${member.mobile || ""}`,
        `Email: ${member.email || ""}`,
        "",
        "ITEMS",
      ];
      for (const it of items) {
        lines.push(`${it.item_description || ""} | Qty ${it.quantity || 1} | Rs ${it.unit_price || 0} | Discount Rs ${it.discount || 0} | Net Rs ${it.net_amount || 0}`);
      }
      lines.push(
        "",
        `Subtotal: Rs ${invoice.subtotal || 0}`,
        `Discount: Rs ${invoice.discount || 0}`,
        `Late Fee: Rs ${invoice.late_fee || 0}`,
        `Tax: Rs ${invoice.tax || 0}`,
        `Total: Rs ${invoice.total_amount || 0}`,
        `Paid: Rs ${invoice.paid_amount || 0}`,
        `Outstanding: Rs ${invoice.outstanding_amount || 0}`,
        `Status: ${invoice.invoice_status || ""}`
      );
      const pdf = buildSimplePdfBuffer("Wani's Club Level Up - Invoice", lines);
      const fileName = `invoice-${invoice.invoice_number || invoice.invoice_id || "receipt"}.pdf`;
      const result = await sendWhatsAppDocument(phone, {
        fileName,
        mimetype: "application/pdf",
        base64: pdf.toString("base64"),
        caption: message || `Invoice ${invoice.invoice_number || ""} from Wani's Club Level Up`,
      });
      return NextResponse.json(result, { status: result.ok ? 200 : 502 });
    }

    if (!message) return NextResponse.json({ ok: false, message: "Message is required." }, { status: 400 });
    const result = await sendWhatsAppText(phone, message);
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("WhatsApp send error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}
