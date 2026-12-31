import { sendCustomEmail } from "@/lib/email";
import { getRandomNurtureMotivation } from "@/lib/attendanceMessages";

export type RenewalEmailItem = {
  type?: "fees_due" | "reminder";
  subscriptionId?: string;
  to: string;
  memberName?: string;
  planName?: string;
  startDate?: string;
  expiryDate?: string;
  feeAmount?: number | string;
  amountPaid?: number | string;
  outstanding?: number | string;
  dueDate?: string;
};

const inr = (n: unknown) => `Rs ${Number(n || 0).toLocaleString("en-IN")}`;

export function buildRenewalEmail(item: RenewalEmailItem): { subject: string; text: string; html: string } {
  const name = String(item.memberName || "Member").trim() || "Member";
  const planName = String(item.planName || "Membership");
  const isReminder = item.type === "reminder";
  const outstanding = Number(item.outstanding ?? item.feeAmount ?? 0);
  const fee = Number(item.feeAmount ?? 0);
  const dueDate = String(item.dueDate || item.expiryDate || "");
  const period = item.startDate && item.expiryDate ? `${item.startDate} to ${item.expiryDate}` : "";
  const motivation = getRandomNurtureMotivation(name).whatsapp;
  const subject = `${isReminder ? "Fees Due Reminder" : "Fees Due"}: ${planName} Renewal - Wani's Club Level Up`;
  const text = `Hi ${name},\n\n${isReminder ? "This is a friendly reminder that your membership renewal payment is still pending." : "Your membership renewal has been scheduled and the fees are now due."}\n\nPlan: ${planName}${period ? `\nNext Period: ${period}` : ""}\nRenewal Fee: ${inr(fee)}\nOutstanding: ${inr(outstanding)}${dueDate ? `\nDue Date: ${dueDate}` : ""}\n\nPlease contact the studio team to confirm your payment. Your renewal will be activated only after payment is confirmed manually.\n\n${motivation}\n\nTrain • Grow • Thrive\nWani's Club Level Up, Nashik`;
  const html = `<div style="font-family:Arial,sans-serif;background:#0a0a0a;padding:24px"><div style="max-width:560px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden"><div style="padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700">Wani's Club Level Up</div><div style="padding:22px;color:#e4e4e7"><h2 style="margin:0 0 10px 0;color:#fff;font-size:20px">Hi ${name}, your renewal fees are ${isReminder ? "still pending" : "due"}</h2><p style="margin:0 0 8px 0"><b>Plan:</b> ${planName}</p>${period ? `<p style="margin:0 0 8px 0"><b>Next Period:</b> ${period}</p>` : ""}<p style="margin:0 0 8px 0"><b>Renewal Fee:</b> ${inr(fee)}</p><p style="margin:0 0 8px 0"><b>Outstanding:</b> ${inr(outstanding)}</p>${dueDate ? `<p style="margin:0 0 8px 0"><b>Due Date:</b> ${dueDate}</p>` : ""}<p style="margin:0 0 10px 0;color:#a1a1aa;font-size:13px">Your renewal will be activated only after payment is confirmed manually by our team. Please contact the studio to confirm your payment.</p><p style="margin:0;color:#e4e4e7;font-size:13px">${motivation}</p></div></div></div>`;
  return { subject, text, html };
}

export async function sendRenewalEmails(emails: unknown): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  const list = Array.isArray(emails) ? (emails as RenewalEmailItem[]) : [];
  for (const item of list) {
    if (!item?.to) { failed++; continue; }
    const msg = buildRenewalEmail(item);
    const res = await sendCustomEmail({ to: item.to, subject: msg.subject, html: msg.html, text: msg.text });
    if (res.ok) sent++;
    else failed++;
  }
  return { sent, failed };
}
