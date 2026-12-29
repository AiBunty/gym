import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

type Lead = Record<string, unknown>;

const STAGES: { key: string; label: string }[] = [
  { key: "ENQUIRY", label: "Enquiry" },
  { key: "REGISTERED", label: "Registered" },
  { key: "INTERESTED", label: "Interested" },
  { key: "CONFUSED", label: "Confused" },
  { key: "NOT_INTERESTED", label: "Not Interested" },
];

const COLUMNS: { header: string; field: string }[] = [
  { header: "Lead ID", field: "lead_id" },
  { header: "Name", field: "full_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "Fitness Goal", field: "goal" },
  { header: "Message", field: "message" },
  { header: "Source", field: "source" },
  { header: "Stage", field: "stage" },
  { header: "Assigned To", field: "assigned_to" },
  { header: "Notes", field: "note_count" },
  { header: "Next Follow-up", field: "next_follow_up" },
  { header: "Created At", field: "created_at" },
  { header: "Updated At", field: "updated_at" },
];

function xmlEscape(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sheetXml(name: string, leads: Lead[]): string {
  const safeName = name.slice(0, 31);
  const headerRow = `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(c.header)}</Data></Cell>`).join("")}</Row>`;
  const rows = leads
    .map(
      (lead) =>
        `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(lead[c.field])}</Data></Cell>`).join("")}</Row>`
    )
    .join("");
  return `<Worksheet ss:Name="${xmlEscape(safeName)}"><Table>${headerRow}${rows}</Table></Worksheet>`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }

    const result = await callAppsScript({ action: "listLeads" });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to load leads." }, { status: 502 });
    }
    const leads: Lead[] = Array.isArray(result.data.leads) ? (result.data.leads as Lead[]) : [];

    const worksheets = [sheetXml("All Leads", leads)];
    for (const stage of STAGES) {
      const stageLeads = leads.filter((l) => String(l.stage || "").toUpperCase() === stage.key);
      worksheets.push(sheetXml(stage.label, stageLeads));
    }

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${worksheets.join("\n")}
</Workbook>`;

    const date = new Date().toISOString().slice(0, 10);
    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="crm-leads-${date}.xls"`,
      },
    });
  } catch (error) {
    console.error("CRM export error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
