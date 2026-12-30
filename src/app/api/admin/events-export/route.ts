import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

type RegRow = Record<string, unknown>;

const COLUMNS: { header: string; field: string }[] = [
  { header: "Registration ID", field: "registration_id" },
  { header: "Event ID", field: "event_id" },
  { header: "Name", field: "full_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "Quantity", field: "quantity" },
  { header: "Amount", field: "amount" },
  { header: "Payment Status", field: "payment_status" },
  { header: "UTR / Reference", field: "payment_reference" },
  { header: "Note", field: "payment_note" },
  { header: "Reviewed By", field: "reviewed_by" },
  { header: "Reviewed At", field: "reviewed_at" },
  { header: "Created At", field: "created_at" },
];

function xmlEscape(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verification = verifyAdminToken(String(body.token || ""));
    if (!verification.ok) return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    const eventId = String(body.eventId || "").trim();
    const result = await callAppsScript({ action: "listEventRegistrations", eventId: eventId || undefined });
    const rows: RegRow[] = Array.isArray(result.data.registrations) ? (result.data.registrations as RegRow[]) : [];
    const headerRow = `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(c.header)}</Data></Cell>`).join("")}</Row>`;
    const bodyRows = rows.map((row) => `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(row[c.field])}</Data></Cell>`).join("")}</Row>`).join("");
    const xml = `<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Event Registrations"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
    const date = new Date().toISOString().slice(0, 10);
    return new Response(xml, { status: 200, headers: { "Content-Type": "application/vnd.ms-excel; charset=utf-8", "Content-Disposition": `attachment; filename="event-registrations-${date}.xls"` } });
  } catch (error) {
    console.error("Event export error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
