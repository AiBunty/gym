import nodemailer from "nodemailer";
import { getCmsDataFromTurso } from "@/lib/turso";
import {
  defaultEmailTemplates,
  normalizeCmsData,
  type CmsData,
  type EmailSettings,
  type EmailTemplates,
} from "@/lib/cms";

export type SubmissionEmailContext = {
  formType: string;
  submittedAt: string;
  name: string;
  email: string;
  phone: string;
  program: string;
  planName: string;
  planPrice: string;
  goal: string;
  batch?: string;
  age?: string;
  gender?: string;
  strengthLevel?: string;
  preferredSlot?: string;
  notes?: string;
  currentWeight?: string;
  targetWeight?: string;
  startDate?: string;
  endDate?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
};

type ResolvedTemplate = {
  userSubject: string;
  userHtml: string;
  userText: string;
  adminSubject: string;
  adminHtml: string;
  adminText: string;
};

function looksLikeHtml(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html");
}

export async function loadEmailConfigFromCms(): Promise<{ emailSettings: EmailSettings; emailTemplates: EmailTemplates }> {
  const payload = await getCmsDataFromTurso();
  const normalized = normalizeCmsData(payload);
  return {
    emailSettings: normalized.emailSettings,
    emailTemplates: normalized.emailTemplates,
  };
}

export async function loadCmsConfigFromRemote(): Promise<CmsData> {
  const payload = await getCmsDataFromTurso();
  return normalizeCmsData(payload);
}

export async function sendCustomEmail(args: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  try {
    const { emailSettings } = await loadEmailConfigFromCms();
    if (!emailSettings?.enabled) return { ok: false, skipped: true, error: "SMTP is not enabled." };
    const transporter = await createTransporter(emailSettings);
    const fromDisplay = emailSettings.fromName?.trim() || "Wani's Club Level Up";
    const fromEmail = emailSettings.fromEmail?.trim() || emailSettings.user;
    if (!args.to?.trim()) return { ok: false, skipped: true, error: "No recipient email." };
    const recipient = args.to.trim();
    const unsubUrl = `${WEBSITE_URL}/api/unsubscribe?email=${encodeURIComponent(recipient)}`;
    const unsubMailto = `mailto:${fromEmail}?subject=${encodeURIComponent("Unsubscribe")}`;
    await transporter.sendMail({
      from: `${fromDisplay} <${fromEmail}>`,
      replyTo: fromEmail,
      to: recipient,
      subject: args.subject,
      html: `${args.html}${buildUnsubscribeHtml(recipient, fromEmail)}`,
      text: `${args.text}${buildUnsubscribeText(recipient, fromEmail)}`,
      headers: {
        "Auto-Submitted": "auto-generated",
        "X-Auto-Response-Suppress": "All",
        "List-Unsubscribe": `<${unsubMailto}>, <${unsubUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Email failed." };
  }
}

export async function sendOtpEmail(to: string, otp: string, purpose = "Admin Login"): Promise<{ ok: boolean; message: string }> {
  const { emailSettings } = await loadEmailConfigFromCms();
  const transporter = await createTransporter(emailSettings);
  const fromDisplay = emailSettings.fromName?.trim() || "Wani's Club Level Up";
  const fromEmail = emailSettings.fromEmail?.trim() || emailSettings.user;
  const recipient = to.trim();
  const unsubUrl = `${WEBSITE_URL}/api/unsubscribe?email=${encodeURIComponent(recipient)}`;
  const unsubMailto = `mailto:${fromEmail}?subject=${encodeURIComponent("Unsubscribe")}`;
  await transporter.sendMail({
    from: `${fromDisplay} <${fromEmail}>`,
    replyTo: fromEmail,
    to: recipient,
    subject: `Your ${purpose} OTP - Wani's Club Level Up`,
    text: `Your one-time password is: ${otp}\nIt expires in 5 minutes. Do not share this code with anyone.${buildUnsubscribeText(recipient, fromEmail)}`,
    html: `<div style="font-family:Arial,sans-serif;background:#0a0a0a;padding:24px"><div style="max-width:520px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden"><div style="padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700">Wani's Club Level Up</div><div style="padding:20px;color:#e4e4e7"><p style="margin:0 0 8px 0">Your one-time password for ${purpose}:</p><p style="margin:0 0 12px 0;font-size:28px;font-weight:800;letter-spacing:6px;color:#ff9f43">${otp}</p><p style="margin:0;color:#a1a1aa;font-size:12px">It expires in 5 minutes. Do not share this code with anyone.</p>${buildUnsubscribeHtml(recipient, fromEmail)}</div></div></div>`,
    headers: {
      "Auto-Submitted": "auto-generated",
      "X-Auto-Response-Suppress": "All",
      "List-Unsubscribe": `<${unsubMailto}>, <${unsubUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  return { ok: true, message: "OTP email sent." };
}

export function applyTemplate(template: string, context: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    return context[key] ?? "";
  });
}

function normalizeFormType(formType: string): SubmissionEmailContext["formType"] {
  return String(formType || "").trim().toLowerCase();
}

function resolveFormLabel(formType: string): string {
  const normalized = normalizeFormType(formType);
  if (normalized === "trial") return "2-Day Trial";
  if (normalized === "lead") return "Lead Enquiry";
  if (normalized === "admission") return "Member Admission";
  if (normalized === "purchase") return "Membership Purchase";
  if (normalized === "event") return "Event Registration";
  if (normalized === "plan_enquiry") return "Membership Plan Enquiry";
  if (normalized === "personal_training") return "Personal Training Enquiry";
  if (normalized === "weight_loss_program") return "LAP / Weight Loss Program";
  return formType || "Website Form";
}

const CLUB_NAME = "Wani's Club Level Up";
const COACH_NAME = "Coach Sayali Wani";
const CONTACT_PHONE_DISPLAY = "+91 91582 43377";
const CONTACT_PHONE_E164 = "919158243377";
const WHATSAPP_URL = `https://wa.me/${CONTACT_PHONE_E164}?text=${encodeURIComponent(
  "Hi Coach Sayali Wani, I have a query about Wani's Club Level Up."
)}`;
const CALL_URL = `tel:+${CONTACT_PHONE_E164}`;
const WEBSITE_URL = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "https://clublevelup.vercel.app";
const LOCATION_URL =
  "https://www.google.com/maps/search/?api=1&query=Wani%27s+Club+Level+Up+Nashik";

function buildTrialOfferHtml(formType: string): string {
  if (normalizeFormType(formType) !== "trial") return "";
  return "<div style=\"margin-top:14px;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,125,0,0.4);background:rgba(255,125,0,0.08);color:#f4f4f5\"><p style=\"margin:0;font-size:13px;line-height:1.5\"><strong style=\"color:#ff9f43\">Offer Included:</strong> Your trial includes <strong>1 complimentary shake</strong> during your 2-day pass.</p></div>";
}

function buildTrialOfferText(formType: string): string {
  if (normalizeFormType(formType) !== "trial") return "";
  return "\n\nOffer Included: Your trial includes 1 complimentary shake during your 2-day pass.";
}

function buildProfessionalSignatureHtml(): string {
  return `<div style="margin-top:18px;padding-top:14px;border-top:1px solid #3f3f46;color:#d4d4d8">
    <p style="margin:0 0 4px 0;font-size:14px;font-weight:700;color:#fafafa">${COACH_NAME}</p>
    <p style="margin:0 0 10px 0;font-size:12px;color:#a1a1aa">${CLUB_NAME}</p>
    <p style="margin:0 0 8px 0;font-size:12px;line-height:1.6;color:#d4d4d8">
      Website: <a href="${WEBSITE_URL}" style="color:#ff9f43;text-decoration:none">${WEBSITE_URL}</a><br/>
      Location: <a href="${LOCATION_URL}" style="color:#ff9f43;text-decoration:none">Open in Google Maps</a><br/>
      Contact: <a href="${CALL_URL}" style="color:#ff9f43;text-decoration:none">${CONTACT_PHONE_DISPLAY}</a>
    </p>
    <div style="margin-top:10px">
      <a href="${WHATSAPP_URL}" style="display:inline-block;margin-right:8px;padding:9px 14px;border-radius:10px;background:#22c55e;color:#041307;font-size:12px;font-weight:700;text-decoration:none">WhatsApp</a>
      <a href="${CALL_URL}" style="display:inline-block;padding:9px 14px;border-radius:10px;background:#ff7d00;color:#111111;font-size:12px;font-weight:700;text-decoration:none">Call</a>
    </div>
  </div>`;
}

function buildProfessionalSignatureText(): string {
  return `\n\n---\n${COACH_NAME}\n${CLUB_NAME}\nWebsite: ${WEBSITE_URL}\nLocation: ${LOCATION_URL}\nPhone: ${CONTACT_PHONE_DISPLAY}\nWhatsApp: ${WHATSAPP_URL}\nCall: ${CALL_URL}`;
}

export function buildUnsubscribeHtml(recipientEmail: string, mailtoEmail: string): string {
  const url = `${WEBSITE_URL}/api/unsubscribe?email=${encodeURIComponent(recipientEmail)}`;
  const mailto = `mailto:${mailtoEmail}?subject=${encodeURIComponent("Unsubscribe")}&body=${encodeURIComponent("Please unsubscribe me from these emails.")}`;
  return `<div style="margin-top:14px;padding-top:12px;border-top:1px solid #27272a;color:#71717a;font-size:11px;line-height:1.6;font-family:Arial,sans-serif">
    <p style="margin:0">You are receiving this email because you contacted or enquired with ${CLUB_NAME}.</p>
    <p style="margin:4px 0 0 0">Don't want these emails? <a href="${url}" style="color:#a1a1aa;text-decoration:underline">Unsubscribe here</a> or reply with "UNSUBSCRIBE". <a href="${mailto}" style="color:#71717a;text-decoration:underline">Email us</a>.</p>
  </div>`;
}

export function buildUnsubscribeText(recipientEmail: string, mailtoEmail: string): string {
  const url = `${WEBSITE_URL}/api/unsubscribe?email=${encodeURIComponent(recipientEmail)}`;
  return `\n\nYou are receiving this email because you contacted or enquired with ${CLUB_NAME}.\nDon't want these emails? Unsubscribe: ${url} or reply with "UNSUBSCRIBE".\nContact: ${mailtoEmail}`;
}

function withEmailFooter({
  html,
  text,
  formType,
  recipientEmail,
  mailtoEmail,
}: {
  html: string;
  text: string;
  formType: string;
  recipientEmail: string;
  mailtoEmail: string;
}) {
  return {
    html: `${html}${buildTrialOfferHtml(formType)}${buildProfessionalSignatureHtml()}${buildUnsubscribeHtml(recipientEmail, mailtoEmail)}`,
    text: `${text}${buildTrialOfferText(formType)}${buildProfessionalSignatureText()}${buildUnsubscribeText(recipientEmail, mailtoEmail)}`,
  };
}

function usingGlobalDefaultTemplates(emailTemplates: EmailTemplates): boolean {
  return (
    emailTemplates.userSubject === defaultEmailTemplates.userSubject &&
    emailTemplates.userHtml === defaultEmailTemplates.userHtml &&
    emailTemplates.userText === defaultEmailTemplates.userText &&
    emailTemplates.adminSubject === defaultEmailTemplates.adminSubject &&
    emailTemplates.adminHtml === defaultEmailTemplates.adminHtml &&
    emailTemplates.adminText === defaultEmailTemplates.adminText
  );
}

function resolveFormTemplates(context: SubmissionEmailContext): ResolvedTemplate {
  const formType = normalizeFormType(context.formType);
  const formLabel = resolveFormLabel(context.formType);

  if (formType === "lead") {
    return {
      userSubject: "Enquiry Received - Wani's Club Level Up",
      userText:
        "Hi {{name}}, thank you for reaching out to Wani's Club Level Up. We have received your enquiry and our team will contact you shortly. Goal: {{goal}}. Message: {{notes}}.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, your enquiry is received</h2><p style=\"margin:0 0 8px 0\">Goal: <b>{{goal}}</b></p><p style=\"margin:0 0 8px 0\">Message: {{notes}}</p><p style=\"margin:0;color:#a1a1aa\">Our team will contact you shortly.</p></div></div></div>",
      adminSubject: "New Lead Enquiry - {{name}}",
      adminText:
        "New lead: {{name}} | {{phone}} | {{email}} | Goal: {{goal}} | Message: {{notes}} | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">New Lead Enquiry</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Mobile:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Goal:</b> {{goal}}</p><p style=\"margin:0 0 8px 0\"><b>Message:</b> {{notes}}</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "admission") {
    return {
      userSubject: "Admission Confirmation - Wani's Club Level Up",
      userText:
        "Hi {{name}}, welcome to Wani's Club Level Up! Your admission is confirmed. Plan: {{planName}}. Start: {{startDate}}. Expiry: {{endDate}}. Our team will guide you further. Your admission form PDF and photo copy are attached.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, your admission is confirmed</h2><p style=\"margin:0 0 8px 0\">Plan: <b>{{planName}}</b></p><p style=\"margin:0 0 8px 0\">Start Date: {{startDate}}</p><p style=\"margin:0 0 8px 0\">Expiry Date: {{endDate}}</p><p style=\"margin:0;color:#a1a1aa\">Your admission form PDF (and uploaded documents/photo) are attached for your records.</p></div></div></div>",
      adminSubject: "New Member Admission - {{name}}",
      adminText:
        "New admission: {{name}} | {{phone}} | {{email}} | Goal: {{goal}} | Plan: {{planName}} | Start: {{startDate}} | Expiry: {{endDate}} | {{submittedAt}}. Admission PDF, photo and documents attached.",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">New Member Admission</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Mobile:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Goal:</b> {{goal}}</p><p style=\"margin:0 0 8px 0\"><b>Plan:</b> {{planName}}</p><p style=\"margin:0 0 8px 0\"><b>Start:</b> {{startDate}} &nbsp; <b>Expiry:</b> {{endDate}}</p><p style=\"margin:0;color:#a1a1aa\">Admission PDF, photo and uploaded documents are attached. Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "event") {
    return {
      userSubject: "Event Registration Confirmation - Wani's Club Level Up",
      userText:
        "Hi {{name}}, your registration for {{planName}} is confirmed! Date & Time: {{startDate}}. Amount: Rs {{planPrice}}. {{notes}}. See you there!",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:600px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, you're confirmed!</h2><p style=\"margin:0 0 8px 0\"><b>{{planName}}</b></p><p style=\"margin:0 0 8px 0\">Date &amp; Time: {{startDate}}</p><p style=\"margin:0 0 8px 0\">Amount Paid: Rs {{planPrice}}</p><p style=\"margin:0;color:#a1a1aa\">{{notes}}</p></div></div></div>",
      adminSubject: "Event Registration Approved - {{name}}",
      adminText: "Event registration approved: {{name}} | {{phone}} | {{email}} | {{planName}} | {{startDate}} | Rs {{planPrice}} | {{notes}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:600px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;padding:20px;color:#e4e4e7\"><h3 style=\"margin:0 0 8px 0;color:#fff\">Event Registration Approved</h3><p style=\"margin:0 0 6px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 6px 0\"><b>Mobile:</b> {{phone}}</p><p style=\"margin:0 0 6px 0\"><b>Event:</b> {{planName}}</p><p style=\"margin:0 0 6px 0\"><b>Date &amp; Time:</b> {{startDate}}</p><p style=\"margin:0\"><b>Amount:</b> Rs {{planPrice}}</p></div></div>",
    };
  }

  if (formType === "purchase") {
    return {
      userSubject: "Purchase Confirmation - Wani's Club Level Up",
      userText:
        "Hi {{name}}, thank you for your purchase at Wani's Club Level Up. Plan: {{planName}}. Amount: Rs {{planPrice}}. Valid till: {{endDate}}. Invoice: {{notes}}.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, your purchase is confirmed</h2><p style=\"margin:0 0 8px 0\">Plan: <b>{{planName}}</b></p><p style=\"margin:0 0 8px 0\">Amount: Rs {{planPrice}}</p><p style=\"margin:0 0 8px 0\">Valid till: {{endDate}}</p><p style=\"margin:0 0 8px 0\">{{notes}}</p><p style=\"margin:0;color:#a1a1aa\">Our team will contact you for activation and payment confirmation.</p></div></div></div>",
      adminSubject: "New Membership Purchase - {{name}}",
      adminText:
        "New purchase: {{name}} | {{phone}} | {{email}} | Plan: {{planName}} | Amount: Rs {{planPrice}} | Valid till: {{endDate}} | {{notes}} | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">New Membership Purchase</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Mobile:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Plan:</b> {{planName}}</p><p style=\"margin:0 0 8px 0\"><b>Amount:</b> Rs {{planPrice}}</p><p style=\"margin:0 0 8px 0\"><b>Valid till:</b> {{endDate}}</p><p style=\"margin:0;color:#a1a1aa\">{{notes}} &middot; {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "trial") {
    return {
      userSubject: "Trial Booking Confirmation - Wani's Club Level Up",
      userText:
        "Hi {{name}}, your 2-Day Trial request is received. Preferred batch: {{batch}}. Our team will contact you shortly.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, trial request confirmed</h2><p style=\"margin:0 0 8px 0\">Preferred batch: <b>{{batch}}</b></p><p style=\"margin:0 0 8px 0\">Goal: {{goal}}</p><p style=\"margin:0 0 8px 0\"><b>Bonus Offer:</b> 1 Complimentary Shake included.</p><p style=\"margin:0;color:#a1a1aa\">Our team will call you shortly with next steps.</p></div></div></div>",
      adminSubject: "New Trial Booking - {{name}}",
      adminText:
        "New trial submission: {{name}} | {{email}} | {{phone}} | Batch: {{batch}} | Goal: {{goal}} | Offer: 1 Complimentary Shake | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Admin Alert - Trial Form</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Phone:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Batch:</b> {{batch}}</p><p style=\"margin:0 0 8px 0\"><b>Goal:</b> {{goal}}</p><p style=\"margin:0 0 8px 0\"><b>Offer:</b> 1 Complimentary Shake</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "plan_enquiry") {
    return {
      userSubject: "Plan Enquiry Received - {{planName}}",
      userText:
        "Hi {{name}}, we received your enquiry for {{planName}} ({{planPrice}}). Our team will share payment details soon.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, enquiry received</h2><p style=\"margin:0 0 8px 0\">Plan: <b>{{planName}}</b></p><p style=\"margin:0 0 8px 0\">Price: <b>{{planPrice}}</b></p><p style=\"margin:0;color:#a1a1aa\">We will contact you with payment and onboarding details.</p></div></div></div>",
      adminSubject: "New Plan Enquiry - {{planName}}",
      adminText:
        "Plan enquiry: {{name}} | {{email}} | {{phone}} | Plan: {{planName}} | Price: {{planPrice}} | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Admin Alert - Plan Enquiry</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Phone:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Plan:</b> {{planName}}</p><p style=\"margin:0 0 8px 0\"><b>Price:</b> {{planPrice}}</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "personal_training") {
    return {
      userSubject: "Personal Training Enquiry Received",
      userText:
        "Hi {{name}}, your Personal Training enquiry is received. Preferred slot: {{preferredSlot}}. We will contact you shortly.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, enquiry received</h2><p style=\"margin:0 0 8px 0\">Preferred Slot: <b>{{preferredSlot}}</b></p><p style=\"margin:0 0 8px 0\">Goal: {{goal}}</p><p style=\"margin:0;color:#a1a1aa\">Our trainer will connect with you shortly.</p></div></div></div>",
      adminSubject: "New Personal Training Enquiry - {{name}}",
      adminText:
        "PT enquiry: {{name}} | {{email}} | {{phone}} | Slot: {{preferredSlot}} | Goal: {{goal}} | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Admin Alert - Personal Training</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Phone:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Preferred Slot:</b> {{preferredSlot}}</p><p style=\"margin:0 0 8px 0\"><b>Goal:</b> {{goal}}</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  if (formType === "weight_loss_program") {
    return {
      userSubject: "{{program}} Registration Received",
      userText:
        "Hi {{name}}, your {{program}} registration is received. Plan: {{planName}}. We will share onboarding details shortly.",
      userHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, registration confirmed</h2><p style=\"margin:0 0 8px 0\">Program: <b>{{program}}</b></p><p style=\"margin:0 0 8px 0\">Plan: <b>{{planName}}</b></p><p style=\"margin:0 0 8px 0\">Start Date: {{startDate}}</p><p style=\"margin:0;color:#a1a1aa\">Our team will contact you with the next steps.</p></div></div></div>",
      adminSubject: "New {{program}} Registration - {{name}}",
      adminText:
        "Program registration: {{name}} | {{email}} | {{phone}} | Program: {{program}} | Plan: {{planName}} | Goal: {{goal}} | {{submittedAt}}",
      adminHtml:
        "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Admin Alert - LAP/Weight Loss</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Phone:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Program:</b> {{program}}</p><p style=\"margin:0 0 8px 0\"><b>Plan:</b> {{planName}}</p><p style=\"margin:0 0 8px 0\"><b>Goal:</b> {{goal}}</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
    };
  }

  return {
    userSubject: `${formLabel} Request Received`,
    userText:
      "Hi {{name}}, your form submission is received. Our team will contact you shortly.",
    userHtml:
      "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Wani's Club Level Up</div><div style=\"padding:20px;color:#e4e4e7\"><h2 style=\"margin:0 0 10px 0;color:#fff\">Hi {{name}}, submission received</h2><p style=\"margin:0;color:#a1a1aa\">Our team will contact you shortly.</p></div></div></div>",
    adminSubject: `New ${formLabel} Submission - {{name}}`,
    adminText:
      "New submission: {{name}} | {{email}} | {{phone}} | Form: {{formType}} | {{submittedAt}}",
    adminHtml:
      "<div style=\"font-family:Arial,sans-serif;background:#0a0a0a;padding:24px\"><div style=\"max-width:640px;margin:0 auto;background:#111;border:1px solid #27272a;border-radius:14px;overflow:hidden\"><div style=\"padding:18px;background:linear-gradient(90deg,#ff7d00,#ff9f43);color:#111;font-weight:700\">Admin Alert - New Submission</div><div style=\"padding:20px;color:#e4e4e7\"><p style=\"margin:0 0 8px 0\"><b>Name:</b> {{name}}</p><p style=\"margin:0 0 8px 0\"><b>Email:</b> {{email}}</p><p style=\"margin:0 0 8px 0\"><b>Phone:</b> {{phone}}</p><p style=\"margin:0 0 8px 0\"><b>Form:</b> {{formType}}</p><p style=\"margin:0;color:#a1a1aa\">Submitted at {{submittedAt}}</p></div></div></div>",
  };
}

export function getProviderDefaults(provider: EmailSettings["provider"]) {
  switch (provider) {
    case "gmail":
      return { host: "smtp.gmail.com", port: 587, secure: false };
    case "zoho":
      return { host: "smtp.zoho.com", port: 587, secure: false };
    case "stackmail":
      return { host: "smtp.stackmail.com", port: 587, secure: false };
    case "yahoo":
      return { host: "smtp.mail.yahoo.com", port: 587, secure: false };
    case "titan":
      return { host: "smtp.titan.email", port: 587, secure: false };
    default:
      return { host: "", port: 587, secure: false };
  }
}

export async function createTransporter(settings: EmailSettings) {
  if (!settings.enabled) {
    throw new Error("SMTP is disabled in Email Settings.");
  }

  const defaults = getProviderDefaults(settings.provider);
  const host = settings.host || defaults.host;
  const port = Number(settings.port || defaults.port);
  const secure = Boolean(settings.secure);

  if (!host || !settings.user || !settings.password) {
    throw new Error("SMTP host, user and password are required.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: settings.user,
      pass: settings.password,
    },
  });

  await transporter.verify();
  return transporter;
}

export async function sendSubmissionEmails(context: SubmissionEmailContext) {
  const { emailSettings, emailTemplates } = await loadEmailConfigFromCms();
  if (!emailSettings.enabled) return { ok: true, skipped: true as const };

  const transporter = await createTransporter(emailSettings);

  const templateContext: Record<string, string> = {
    formType: context.formType,
    formLabel: resolveFormLabel(context.formType),
    submittedAt: context.submittedAt,
    name: context.name,
    email: context.email,
    phone: context.phone,
    program: context.program || context.planName || "Not specified",
    planName: context.planName || "Not specified",
    planPrice: context.planPrice || "Not specified",
    goal: context.goal || "Not specified",
    batch: context.batch || "Not specified",
    age: context.age || "Not specified",
    gender: context.gender || "Not specified",
    strengthLevel: context.strengthLevel || "Not specified",
    preferredSlot: context.preferredSlot || "Not specified",
    notes: context.notes || "Not specified",
    currentWeight: context.currentWeight || "Not specified",
    targetWeight: context.targetWeight || "Not specified",
    startDate: context.startDate || "Not specified",
    endDate: context.endDate || "Not specified",
  };

  const useCmsTemplates = !usingGlobalDefaultTemplates(emailTemplates);
  const formTemplates = resolveFormTemplates(context);

  const fromDisplay = emailSettings.fromName?.trim() || "Wani's Club Level Up";
  const fromEmail = emailSettings.fromEmail?.trim() || emailSettings.user;
  const from = `${fromDisplay} <${fromEmail}>`;
  const unsubMailto = `mailto:${fromEmail}?subject=${encodeURIComponent("Unsubscribe")}`;

  const buildHeaders = (recipient: string) => {
    const unsubUrl = `${WEBSITE_URL}/api/unsubscribe?email=${encodeURIComponent(recipient)}`;
    return {
      "List-Unsubscribe": `<${unsubMailto}>, <${unsubUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      "Auto-Submitted": "auto-generated",
      "X-Auto-Response-Suppress": "All",
    };
  };

  const sent: string[] = [];

  if (context.email) {
    const userSubjectTemplate = useCmsTemplates ? emailTemplates.userSubject : formTemplates.userSubject;
    const userHtmlTemplate = useCmsTemplates ? emailTemplates.userHtml : formTemplates.userHtml;
    const userTextTemplate = useCmsTemplates ? emailTemplates.userText : formTemplates.userText;
    const userHtml = applyTemplate(userHtmlTemplate, templateContext);
    const userText = applyTemplate(userTextTemplate, templateContext);
    const userContent = withEmailFooter({
      html: userHtml,
      text: userText,
      formType: context.formType,
      recipientEmail: context.email,
      mailtoEmail: fromEmail,
    });

    await transporter.sendMail({
      from,
      replyTo: fromEmail,
      to: context.email,
      subject: applyTemplate(userSubjectTemplate, templateContext),
      html: userContent.html,
      text: userContent.text,
      headers: buildHeaders(context.email),
      attachments: context.attachments,
    });
    sent.push(context.email);
  }

  const adminRecipientSet = new Set(
    (emailSettings.adminNotifyEmails || []).map((e) => String(e || "").trim().toLowerCase()).filter(Boolean)
  );
  const adminRecipients = Array.from(adminRecipientSet);
  if (adminRecipients.length > 0) {
    const adminSubjectTemplate = useCmsTemplates ? emailTemplates.adminSubject : formTemplates.adminSubject;
    const adminHtmlTemplate = useCmsTemplates ? emailTemplates.adminHtml : formTemplates.adminHtml;
    const adminTextTemplate = useCmsTemplates ? emailTemplates.adminText : formTemplates.adminText;
    const adminHtml = applyTemplate(adminHtmlTemplate, templateContext);
    const adminText = applyTemplate(adminTextTemplate, templateContext);
    const adminRecipient = adminRecipients[0];
    const adminContent = withEmailFooter({
      html: adminHtml,
      text: adminText,
      formType: context.formType,
      recipientEmail: adminRecipient,
      mailtoEmail: fromEmail,
    });

    await transporter.sendMail({
      from,
      replyTo: fromEmail,
      to: adminRecipients.join(","),
      subject: applyTemplate(adminSubjectTemplate, templateContext),
      html: adminContent.html,
      text: adminContent.text,
      headers: buildHeaders(adminRecipient),
      attachments: context.attachments,
    });
    sent.push(...adminRecipients);
  }

  return { ok: true, skipped: false as const, sent };
}
