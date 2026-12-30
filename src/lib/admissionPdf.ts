import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import {
  memberDeclaration,
  assumptionOfRisk,
  emergencyConsent,
  healthDeclaration,
  feeRules,
  workoutRules,
  nutritionRules,
  etiquetteRules,
  nutritionDisclaimer,
  mediaConsent,
  governingLaw,
  acknowledgement,
} from "@/lib/admissionTerms";

type Payload = Record<string, unknown>;
type PhotoInput = { content: Buffer; contentType?: string } | null | undefined;

export type AdmissionPdfData = {
  payload: Payload;
  subscription?: Payload | null;
  admissionId: string;
  memberId: string;
  acceptedAt: string;
  rules: { workout: string[]; nutrition: string[]; etiquette: string[] };
  photo?: PhotoInput;
};

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const money = (v: unknown) => (v === "" || v === null || v === undefined ? "-" : `Rs ${Number(v).toLocaleString("en-IN")}`);

const ORANGE = rgb(1, 0.49, 0);
const BLACK = rgb(0.07, 0.07, 0.08);
const GRAY = rgb(0.42, 0.42, 0.46);
const LIGHT = rgb(0.93, 0.93, 0.95);
const WHITE = rgb(1, 1, 1);
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = str(text).replace(/\r/g, "");
  if (!clean.trim()) return [];
  const lines: string[] = [];
  for (const paragraph of clean.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function embedPhoto(doc: PDFDocument, photo: PhotoInput): Promise<PDFImage | null> {
  if (!photo?.content || photo.content.length === 0) return null;
  const bytes = new Uint8Array(photo.content);
  const isJpg = photo.content[0] === 0xff && photo.content[1] === 0xd8;
  const isPng =
    photo.content.length > 8 &&
    photo.content[0] === 0x89 &&
    photo.content[1] === 0x50 &&
    photo.content[2] === 0x4e &&
    photo.content[3] === 0x47;
  try {
    if (isJpg) return await doc.embedJpg(bytes);
    if (isPng) return await doc.embedPng(bytes);
  } catch {
    // fallthrough
  }
  try {
    return await doc.embedJpg(bytes);
  } catch {
    // ignore
  }
  try {
    return await doc.embedPng(bytes);
  } catch {
    return null;
  }
}

export async function buildAdmissionFormPdf(data: AdmissionPdfData): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const photo = await embedPhoto(doc, data.photo);

  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - 16;

  const addPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - 52;
  };

  const drawField = (label: string, value: unknown, x: number, topY: number, w: number, h: number) => {
    page.drawRectangle({ x, y: topY - h, width: w, height: h, borderColor: LIGHT, borderWidth: 0.8, color: WHITE });
    page.drawText(label.toUpperCase(), { x: x + 6, y: topY - 11, size: 6.5, font: bold, color: GRAY });
    const valueText = str(value) || "-";
    const lines = wrapText(valueText, font, 9.5, w - 12).slice(0, h > 38 ? 2 : 1);
    lines.forEach((line, idx) => {
      page.drawText(line, { x: x + 6, y: topY - 23 - idx * 11, size: 9.5, font, color: BLACK });
    });
  };

  const sectionTitle = (title: string, x = MARGIN, topY = y) => {
    page.drawRectangle({ x, y: topY - 16, width: 4, height: 12, color: ORANGE });
    page.drawText(title.toUpperCase(), { x: x + 10, y: topY - 14, size: 9.5, font: bold, color: BLACK });
    return topY - 24;
  };

  // ---------- HEADER BAND ----------
  page.drawRectangle({ x: 0, y: PAGE_H - 84, width: PAGE_W, height: 84, color: ORANGE });
  page.drawText("WANI'S CLUB LEVEL UP", { x: MARGIN, y: PAGE_H - 42, size: 22, font: bold, color: BLACK });
  page.drawText("TRAIN  •  GROW  •  THRIVE", { x: MARGIN, y: PAGE_H - 58, size: 8.5, font: bold, color: BLACK });
  page.drawText("MEMBER ADMISSION FORM", { x: MARGIN, y: PAGE_H - 74, size: 9, font: bold, color: BLACK });
  page.drawText(`Admission ID: ${data.admissionId}`, { x: PAGE_W - MARGIN - 150, y: PAGE_H - 44, size: 8, font: bold, color: BLACK });
  page.drawText(`Member ID: ${data.memberId}`, { x: PAGE_W - MARGIN - 150, y: PAGE_H - 56, size: 8, font: bold, color: BLACK });
  page.drawText(`Date: ${str(data.payload.admissionDate || new Date().toISOString().slice(0, 10))}`, { x: PAGE_W - MARGIN - 150, y: PAGE_H - 68, size: 8, font: bold, color: BLACK });

  y = PAGE_H - 98;

  // ---------- PHOTO BOX ----------
  const photoX = PAGE_W - MARGIN - 108;
  const photoTop = y;
  const photoW = 108;
  const photoH = 138;
  page.drawRectangle({ x: photoX, y: photoTop - photoH, width: photoW, height: photoH, borderColor: GRAY, borderWidth: 1, color: LIGHT });
  if (photo) {
    const dims = photo.scaleToFit(photoW - 8, photoH - 8);
    page.drawImage(photo, {
      x: photoX + (photoW - dims.width) / 2,
      y: photoTop - photoH + (photoH - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
  } else {
    page.drawText("MEMBER PHOTO", { x: photoX + 18, y: photoTop - photoH / 2, size: 7, font: bold, color: GRAY });
  }
  page.drawText("MEMBER PHOTO", { x: photoX + 26, y: photoTop - photoH - 10, size: 6.5, font: bold, color: GRAY });

  // ---------- PERSONAL DETAILS (left of photo) ----------
  const leftW = CONTENT_W - photoW - 14; // 393
  y = sectionTitle("Personal Details", MARGIN, y + 6);
  drawField("Full Name", data.payload.fullName, MARGIN, y, leftW, 42);
  drawField("Member ID", data.memberId, MARGIN, y - 48, leftW / 2 - 5, 36);
  drawField("Date of Birth", data.payload.dob, MARGIN + leftW / 2 + 5, y - 48, leftW / 2 - 5, 36);
  drawField("Gender", data.payload.gender, MARGIN, y - 90, leftW / 2 - 5, 36);
  drawField("Mobile Number", data.payload.mobile, MARGIN + leftW / 2 + 5, y - 90, leftW / 2 - 5, 36);
  drawField("Email Address", data.payload.email, MARGIN, y - 132, leftW, 36);

  y = photoTop - photoH - 24;
  drawField("Joining Date", data.payload.joiningDate, MARGIN, y, 150, 34);
  drawField("Batch Timing", data.payload.batch, MARGIN + 160, y, 190, 34);
  drawField("Fitness Goal", data.payload.fitnessGoal, MARGIN + 360, y, 155, 34);
  drawField("Address", data.payload.address, MARGIN, y - 40, CONTENT_W, 34);

  y = y - 84;
  y = sectionTitle("Emergency Contact", MARGIN, y);
  drawField("Contact Name", data.payload.emergencyContactName, MARGIN, y, 200, 36);
  drawField("Contact Phone", data.payload.emergencyContactPhone, MARGIN + 210, y, 160, 36);
  drawField("Relation", data.payload.emergencyContactRelation, MARGIN + 380, y, CONTENT_W - 380, 36);

  y = y - 48;
  y = sectionTitle("Health / Allergy Information", MARGIN, y);
  drawField("Medical conditions, injuries, allergies", data.payload.healthInfo || "None provided", MARGIN, y, CONTENT_W, 46);

  // ---------- MEMBERSHIP PLAN ----------
  y = y - 58;
  y = sectionTitle("Membership Plan & Payment", MARGIN, y);
  const sub = (data.subscription || {}) as Payload;
  const plan = (data.payload.plan || {}) as Payload;
  drawField("Plan", sub.planName || plan.planName || "Not selected", MARGIN, y, 230, 36);
  drawField("Start Date", sub.startDate || plan.startDate, MARGIN + 240, y, 130, 36);
  drawField("Expiry Date", sub.expiryDate, MARGIN + 380, y, CONTENT_W - 380, 36);
  drawField("Total Fee", money(plan.feeAmount ?? sub.feeAmount), MARGIN, y - 42, 160, 36);
  drawField("Amount Paid", money(plan.amountPaid ?? sub.amountPaid), MARGIN + 170, y - 42, 160, 36);
  drawField("Payment Method", plan.paymentMethod, MARGIN + 340, y - 42, CONTENT_W - 340, 36);

  // ---------- DECLARATION + SIGNATURES ----------
  y = y - 88;
  y = sectionTitle("Member Declaration & Acknowledgement", MARGIN, y);
  const declarationText = `I confirm that the information provided in this admission form is true and complete. I have read and understood the club rules, fee rules and liability terms (detailed on the following pages), and I voluntarily agree to abide by them. Participation in workouts is voluntary and Wani's Club Level Up is not liable for injuries or health issues arising during training, except caused by gross negligence.`;
  const declLines = wrapText(declarationText, font, 8.5, CONTENT_W - 12);
  const declH = declLines.length * 11 + 28;
  page.drawRectangle({ x: MARGIN, y: y - declH, width: CONTENT_W, height: declH, borderColor: LIGHT, borderWidth: 0.8, color: WHITE });
  declLines.forEach((line, idx) => {
    page.drawText(line, { x: MARGIN + 6, y: y - 14 - idx * 11, size: 8.5, font, color: BLACK });
  });
  page.drawText(`Status: ${str(data.payload.liabilityAccepted) === "false" ? "NOT ACCEPTED" : "YES - I AGREE"}`, {
    x: MARGIN + 6,
    y: y - declH + 9,
    size: 8,
    font: bold,
    color: BLACK,
  });
  page.drawText(`Accepted At: ${data.acceptedAt}`, { x: MARGIN + 160, y: y - declH + 9, size: 8, font, color: GRAY });

  y = y - declH - 34;
  page.drawText("Member Signature: ______________________________", { x: MARGIN, y, size: 9, font, color: BLACK });
  page.drawText("Date: ____________", { x: MARGIN + 330, y, size: 9, font, color: BLACK });
  y -= 26;
  page.drawText("Guardian Signature (if minor): ______________________________", { x: MARGIN, y, size: 9, font, color: BLACK });
  y -= 26;
  page.drawText("Club Staff / Authorised Signatory: ______________________________", { x: MARGIN, y, size: 9, font, color: BLACK });
  page.drawText("Date: ____________", { x: MARGIN + 330, y, size: 9, font, color: BLACK });

  // ---------- PAGE 2+: RULES & REGULATIONS ----------
  addPage();
  const ensureSpace = (needed: number) => {
    if (y - needed < 50) addPage();
  };
  const drawSection = (title: string, items: string[]) => {
    ensureSpace(30);
    y = sectionTitle(title, MARGIN, y);
    for (const item of items) {
      const lines = wrapText(item, font, 8.6, CONTENT_W - 8);
      for (const line of lines) {
        ensureSpace(13);
        page.drawText(line, { x: MARGIN, y: y - 9, size: 8.6, font, color: BLACK });
        y -= 12;
      }
      y -= 2;
    }
    y -= 8;
  };

  const drawParagraph = (text: string) => {
    const lines = wrapText(text, font, 8.6, CONTENT_W);
    for (const line of lines) {
      ensureSpace(12);
      page.drawText(line, { x: MARGIN, y: y - 9, size: 8.6, font, color: BLACK });
      y -= 12;
    }
    y -= 6;
  };

  drawSection("Member Declaration", memberDeclaration);
  drawSection("Assumption of Risk & Liability Waiver", assumptionOfRisk);
  drawSection("Emergency Contact Consent", emergencyConsent);
  drawSection("Health Declaration", healthDeclaration);
  drawSection("Membership Fees & Payment Rules", feeRules);
  drawSection("Workout Membership Rules", data.rules.workout.length ? data.rules.workout : workoutRules);
  drawSection("Nutrition Subscription Rules", data.rules.nutrition.length ? data.rules.nutrition : nutritionRules);
  drawSection("Nutrition Disclaimer", nutritionDisclaimer);
  drawSection("Gym Etiquette", data.rules.etiquette.length ? data.rules.etiquette : etiquetteRules);
  drawSection("Media Consent", mediaConsent);
  drawSection("Governing Law & Jurisdiction", governingLaw);
  drawSection("Acknowledgement", acknowledgement);
  drawParagraph("Respect the space. Respect the people. Respect your fitness journey.");
  drawParagraph("This document is a record of the member's admission and agreement to the club rules, fee rules and liability terms. It is recommended that the club obtains independent legal review of this template.");

  // ---------- FOOTERS ----------
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawText(`Wani's Club Level Up  •  Nashik  •  Member Admission Form  •  Page ${idx + 1} of ${totalPages}`, {
      x: MARGIN,
      y: 24,
      size: 7.5,
      font,
      color: GRAY,
    });
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
