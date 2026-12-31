import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";
import { sendRenewalEmails } from "@/lib/subscriptionMessages";

export const dynamic = "force-dynamic";

async function run(request: NextRequest) {
  try {
    const secret = String(process.env.CRON_SECRET || "").trim();
    if (!secret) {
      return NextResponse.json({ ok: false, message: "CRON_SECRET is not configured." }, { status: 500 });
    }
    const auth = request.headers.get("authorization") || "";
    const provided = auth.replace(/^Bearer\s+/i, "").trim() || String(request.nextUrl.searchParams.get("secret") || "");
    if (provided !== secret) {
      return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
    }
    const asOfDate = request.nextUrl.searchParams.get("date") || undefined;
    const result = await callAppsScript({ action: "processAutoRenewals", asOfDate, actor: "cron" });
    if (!result.ok || !(result.data as { ok?: boolean })?.ok) {
      return NextResponse.json({ ok: false, message: String(result.data?.message || "Renewal job failed.") }, { status: 500 });
    }
    const data = result.data as Record<string, unknown>;
    const emails = data.emails;
    const mail = await sendRenewalEmails(emails);
    const summary: Record<string, unknown> = { ...data, emailsSent: mail.sent, emailsFailed: mail.failed };
    delete summary.emails;
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Cron renewal error:", error);
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Server error" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
