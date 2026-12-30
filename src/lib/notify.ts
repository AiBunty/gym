import { isWhatsAppConfigured, sendWhatsAppDocument, sendWhatsAppText } from "@/lib/whatsapp";

export type WhatsAppConfirmationInput = {
  formType: string;
  name?: string;
  phone?: string;
  planName?: string;
  planPrice?: string | number;
  batch?: string;
  expiry?: string;
  reference?: string;
  note?: string;
};

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

export function buildWhatsAppConfirmationMessage(input: WhatsAppConfirmationInput): string {
  const name = str(input.name) || "there";
  const formType = str(input.formType).toLowerCase();
  const planName = str(input.planName);
  const price = str(input.planPrice);
  const batch = str(input.batch);
  const expiry = str(input.expiry);
  const reference = str(input.reference);
  const note = str(input.note);

  if (formType === "trial") {
    return `Hi ${name}, your FREE 2-DAY TRIAL at Wani's Club Level Up is confirmed!${batch ? ` Batch: ${batch}.` : ""} Please bring indoor shoes, comfortable workout clothes, a small towel and a water bottle. See you at the club!`;
  }
  if (formType === "lead" || formType === "enquiry") {
    return `Hi ${name}, thank you for contacting Wani's Club Level Up! We have received your enquiry and our team will get back to you shortly.`;
  }
  if (formType === "plan_enquiry") {
    return `Hi ${name}, we've received your enquiry for ${planName || "a membership plan"}${price ? ` (Rs ${price})` : ""}. Our team will contact you shortly to complete your membership.`;
  }
  if (formType === "personal_training") {
    return `Hi ${name}, your Personal Training enquiry at Wani's Club Level Up has been received.${note ? ` Preferred slot: ${note}.` : ""} Our team will contact you shortly.`;
  }
  if (formType === "weight_loss_program") {
    return `Hi ${name}, your LAP / Weight Loss Program registration has been received.${planName ? ` Plan: ${planName}.` : ""} Our team will contact you shortly.`;
  }
  if (formType === "purchase") {
    return `Hi ${name}, your ${planName || "purchase"} at Wani's Club Level Up is confirmed!${price ? ` Amount: Rs ${price}.` : ""}${expiry ? ` Valid till ${expiry}.` : ""}${reference ? ` Invoice: ${reference}.` : ""} Welcome to the club!`;
  }
  if (formType === "admission") {
    return `Hi ${name}, welcome to Wani's Club Level Up! Your admission is confirmed.${reference ? ` Member ID: ${reference}.` : ""}${planName ? ` Plan: ${planName}.` : ""}${expiry ? ` Valid till ${expiry}.` : ""}`;
  }
  if (formType === "event") {
    return `Hi ${name}, your registration for ${planName || "the event"} at Wani's Club Level Up is confirmed!${expiry ? ` Date: ${expiry}.` : ""}${reference ? ` Registration ID: ${reference}.` : ""} See you there!`;
  }
  return `Hi ${name}, we have received your submission at Wani's Club Level Up. Our team will contact you shortly.`;
}

export async function sendWhatsAppConfirmation(input: WhatsAppConfirmationInput): Promise<{ ok: boolean; message: string }> {
  if (!isWhatsAppConfigured()) return { ok: false, message: "WhatsApp API not configured." };
  const phone = str(input.phone);
  if (!phone) return { ok: false, message: "No phone number." };
  try {
    const res = await sendWhatsAppText(phone, buildWhatsAppConfirmationMessage(input));
    return { ok: res.ok, message: res.message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "WhatsApp send failed." };
  }
}

export async function sendWhatsAppAdmissionPdf(
  phone: string,
  pdfBuffer: Buffer,
  fileName: string,
  caption: string
): Promise<{ ok: boolean; message: string }> {
  if (!isWhatsAppConfigured()) return { ok: false, message: "WhatsApp API not configured." };
  if (!str(phone)) return { ok: false, message: "No phone number." };
  try {
    const doc = await sendWhatsAppDocument(phone, {
      fileName,
      mimetype: "application/pdf",
      base64: pdfBuffer.toString("base64"),
      caption,
    });
    if (doc.ok) return { ok: true, message: doc.message };
    const fallback = await sendWhatsAppText(phone, caption);
    return { ok: fallback.ok, message: fallback.message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "WhatsApp send failed." };
  }
}
