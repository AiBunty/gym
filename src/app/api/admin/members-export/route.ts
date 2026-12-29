import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

type MemberRow = Record<string, unknown>;

const PIPELINES: { key: string; label: string }[] = [
  { key: "ACTIVE", label: "Active" },
  { key: "ON_BREAK", label: "On Break" },
  { key: "DISCONTINUED", label: "Discontinued" },
];

const COLUMNS: { header: string; field: string }[] = [
  { header: "Member ID", field: "member_id" },
  { header: "Name", field: "full_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "Joining Date", field: "joining_date" },
  { header: "Fitness Goal", field: "fitness_goal" },
  { header: "Pipeline", field: "pipeline_status" },
  { header: "Plan", field: "plan_name" },
  { header: "Start Date", field: "start_date" },
  { header: "Expiry Date", field: "expiry_date" },
  { header: "Days Left", field: "days_left" },
  { header: "Subscription Status", field: "subscription_status" },
  { header: "Payment Status", field: "payment_status" },
  { header: "Fee", field: "fee_amount" },
  { header: "Paid", field: "amount_paid" },
  { header: "Emergency Contact", field: "emergency_contact_name" },
  { header: "Emergency Phone", field: "emergency_contact_phone" },
  { header: "Liability Accepted", field: "liability_accepted" },
];

function xmlEscape(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sheetXml(name: string, rows: MemberRow[]): string {
  const headerRow = `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(c.header)}</Data></Cell>`).join("")}</Row>`;
  const body = rows
    .map((row) => `<Row>${COLUMNS.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(row[c.field])}</Data></Cell>`).join("")}</Row>`)
    .join("");
  return `<Worksheet ss:Name="${xmlEscape(name.slice(0, 31))}"><Table>${headerRow}${body}</Table></Worksheet>`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const pipeline = String(body.pipeline || "").trim().toUpperCase();
    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }

    const result = await callAppsScript({ action: "listMembershipPipeline" });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: "Unable to load members." }, { status: 502 });
    }
    const members: MemberRow[] = Array.isArray(result.data.members) ? (result.data.members as MemberRow[]) : [];

    const worksheets: string[] = [];
    if (pipeline && PIPELINES.some((p) => p.key === pipeline)) {
      const label = PIPELINES.find((p) => p.key === pipeline)?.label || pipeline;
      worksheets.push(sheetXml(label, members.filter((m) => String(m.pipeline_status || "").toUpperCase() === pipeline)));
    } else {
      worksheets.push(sheetXml("All Members", members));
      for (const p of PIPELINES) {
        worksheets.push(sheetXml(p.label, members.filter((m) => String(m.pipeline_status || "").toUpperCase() === p.key)));
      }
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
        "Content-Disposition": `attachment; filename="registered-members-${pipeline ? pipeline.toLowerCase() + "-" : ""}${date}.xls"`,
      },
    });
  } catch (error) {
    console.error("Members export error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
