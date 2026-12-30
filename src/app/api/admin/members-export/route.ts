import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
type Col = { header: string; field: string };

const PIPELINES: { key: string; label: string }[] = [
  { key: "ACTIVE", label: "Active" },
  { key: "ON_BREAK", label: "On Break" },
  { key: "DISCONTINUED", label: "Discontinued" },
];

const MEMBER_COLUMNS: Col[] = [
  { header: "Member ID", field: "member_id" },
  { header: "Name", field: "full_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "Joining Date", field: "joining_date" },
  { header: "Fitness Goal", field: "fitness_goal" },
  { header: "Batch", field: "batch" },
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

const ADMISSION_COLUMNS: Col[] = [
  { header: "Admission ID", field: "admission_id" },
  { header: "Member ID", field: "member_id" },
  { header: "Name", field: "full_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "DOB", field: "dob" },
  { header: "Gender", field: "gender" },
  { header: "Address", field: "address" },
  { header: "Fitness Goal", field: "fitness_goal" },
  { header: "Joining Date", field: "joining_date" },
  { header: "Batch", field: "batch" },
  { header: "Emergency Contact", field: "emergency_contact_name" },
  { header: "Emergency Phone", field: "emergency_contact_phone" },
  { header: "Relation", field: "emergency_contact_relation" },
  { header: "Health Info", field: "health_info" },
  { header: "Liability Accepted", field: "liability_accepted" },
  { header: "Accepted At", field: "liability_accepted_at" },
  { header: "Admission Date", field: "admission_date" },
];

const SUBSCRIPTION_COLUMNS: Col[] = [
  { header: "Subscription ID", field: "subscription_id" },
  { header: "Member ID", field: "member_id" },
  { header: "Member Name", field: "member_name" },
  { header: "Mobile", field: "mobile" },
  { header: "Email", field: "email" },
  { header: "Plan", field: "plan_name" },
  { header: "Duration Months", field: "duration_months" },
  { header: "Duration Days", field: "duration_days" },
  { header: "Start Date", field: "start_date" },
  { header: "Expiry Date", field: "expiry_date" },
  { header: "Days Left", field: "days_left" },
  { header: "Fee", field: "fee_amount" },
  { header: "Paid", field: "amount_paid" },
  { header: "Payment Status", field: "payment_status" },
  { header: "Status", field: "status" },
  { header: "Payment Method", field: "payment_method" },
  { header: "Created At", field: "created_at" },
];

function xmlEscape(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function sheetXml(name: string, columns: Col[], rows: Row[]): string {
  const headerRow = `<Row>${columns.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(c.header)}</Data></Cell>`).join("")}</Row>`;
  const body = rows.map((row) => `<Row>${columns.map((c) => `<Cell><Data ss:Type="String">${xmlEscape(row[c.field])}</Data></Cell>`).join("")}</Row>`).join("");
  return `<Worksheet ss:Name="${xmlEscape(name.slice(0, 31))}"><Table>${headerRow}${body}</Table></Worksheet>`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const pipeline = String(body.pipeline || "").trim().toUpperCase();
    const exportType = String(body.type || "members").toLowerCase();
    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }

    const worksheets: string[] = [];
    let fileLabel = "registered-members";

    if (exportType === "admissions") {
      const result = await callAppsScript({ action: "listAdmissions" });
      if (!result.ok) return NextResponse.json({ ok: false, message: "Unable to load admissions." }, { status: 502 });
      const rows: Row[] = Array.isArray(result.data.admissions) ? (result.data.admissions as Row[]) : [];
      worksheets.push(sheetXml("Admissions", ADMISSION_COLUMNS, rows));
      fileLabel = "admissions";
    } else if (exportType === "subscriptions") {
      const result = await callAppsScript({ action: "listMemberSubscriptions" });
      if (!result.ok) return NextResponse.json({ ok: false, message: "Unable to load subscriptions." }, { status: 502 });
      const rows: Row[] = Array.isArray(result.data.subscriptions) ? (result.data.subscriptions as Row[]) : [];
      worksheets.push(sheetXml("Subscriptions", SUBSCRIPTION_COLUMNS, rows));
      fileLabel = "member-subscriptions";
    } else {
      const result = await callAppsScript({ action: "listMembershipPipeline" });
      if (!result.ok) {
        return NextResponse.json({ ok: false, message: "Unable to load members." }, { status: 502 });
      }
      const members: Row[] = Array.isArray(result.data.members) ? (result.data.members as Row[]) : [];
      if (pipeline && PIPELINES.some((p) => p.key === pipeline)) {
        const label = PIPELINES.find((p) => p.key === pipeline)?.label || pipeline;
        worksheets.push(sheetXml(label, MEMBER_COLUMNS, members.filter((m) => String(m.pipeline_status || "").toUpperCase() === pipeline)));
        fileLabel = `registered-members-${pipeline.toLowerCase()}`;
      } else {
        worksheets.push(sheetXml("All Members", MEMBER_COLUMNS, members));
        for (const p of PIPELINES) {
          worksheets.push(sheetXml(p.label, MEMBER_COLUMNS, members.filter((m) => String(m.pipeline_status || "").toUpperCase() === p.key)));
        }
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
        "Content-Disposition": `attachment; filename="${fileLabel}-${date}.xls"`,
      },
    });
  } catch (error) {
    console.error("Members export error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
