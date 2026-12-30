import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { callAppsScript } from "@/lib/appsScript";
import { sendSubmissionEmails } from "@/lib/email";
import { sendWhatsAppConfirmation } from "@/lib/notify";

const ALLOWED_ACTIONS = new Set([
  "listPackagesAdmin",
  "savePackage",
  "publishPolicy",
  "getPublishedPolicy",
  "policyVersionHistory",
  "acceptPolicy",
  "listMembers",
  "getDashboardSummary",
  "getReports",
  "listShakeRequests",
  "approveShakeRequest",
  "rejectShakeRequest",
  "redeemShakeDirect",
  "reverseShakeTransaction",
  "getSubscriptionCard",
  "recordPayment",
  "listEmailQueue",
  "queueNotification",
  "getAuditLogs",
  "computeLateFee",
  "getMemberDashboard",
  "listLeads",
  "createLead",
  "updateLeadStage",
  "addLeadNote",
  "listLeadNotes",
  "createAdmission",
  "listAdmissions",
  "listMembershipPipeline",
  "updateMemberPipeline",
  "listMemberSubscriptions",
  "createMemberSubscription",
  "renewMemberSubscription",
  "updateSubscriptionStatus",
  "getMembershipSummary",
  "saveMemberPhoto",
  "getMemberPhoto",
  "updateAdmission",
  "deleteAdmission",
  "listAttendance",
  "markAttendance",
  "bulkMarkAttendance",
  "getAttendanceSummary",
  "getAttendanceHistory",
  "listEvents",
  "getEvent",
  "createEvent",
  "updateEvent",
  "deleteEvent",
  "listEventRegistrations",
  "approveEventRegistration",
  "rejectEventRegistration",
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const action = String(body.action || "");

    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }
    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json({ ok: false, message: "Action not allowed." }, { status: 400 });
    }

    const result = await callAppsScript({ ...body, token: undefined, actorEmail: verification.payload.username });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: String(result.data.message || "Request failed.") }, { status: result.status });
    }

    if (action === "createLead" && result.data.ok && !result.data.duplicate) {
      try {
        await sendSubmissionEmails({
          formType: "lead",
          submittedAt: new Date().toISOString(),
          name: String(body.fullName ?? body.name ?? "").trim(),
          email: String(body.email ?? "").trim(),
          phone: String(body.mobile ?? body.phone ?? "").trim(),
          program: "Website Enquiry",
          planName: "Not specified",
          planPrice: "Not specified",
          goal: String(body.goal ?? "").trim(),
          notes: String(body.message ?? "").trim(),
        });
      } catch (mailError) {
        console.error("Admin lead email error:", mailError);
      }
      try {
        await sendWhatsAppConfirmation({
          formType: "lead",
          name: String(body.fullName ?? body.name ?? "").trim(),
          phone: String(body.mobile ?? body.phone ?? "").trim(),
        });
      } catch (waError) {
        console.error("Admin lead WhatsApp error:", waError);
      }
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Admin action error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
