import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const ORANGE = rgb(1, 0.49, 0);
const BLACK = rgb(0.07, 0.07, 0.08);
const DARK = rgb(0.18, 0.18, 0.2);
const GRAY = rgb(0.42, 0.42, 0.46);
const WHITE = rgb(1, 1, 1);

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(cand, size) <= maxWidth) cur = cand;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function centerText(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color: ReturnType<typeof rgb>, pageWidth: number) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (pageWidth - w) / 2, y, size, font, color });
}

export async function buildQrPosterPdf(args: { title: string; subtitle: string; url: string; size?: "A4" | "A5" }): Promise<Buffer> {
  const [pageW, pageH] = args.size === "A5" ? [419.53, 595.28] : [595.28, 841.89];
  const doc = await PDFDocument.create();
  const page = doc.addPage([pageW, pageH]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // White background
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: WHITE });

  // Header band
  const headerH = args.size === "A5" ? 86 : 112;
  page.drawRectangle({ x: 0, y: pageH - headerH, width: pageW, height: headerH, color: ORANGE });

  // Logo
  try {
    const logoPath = path.join(process.cwd(), "public", "admin-icon-512.png");
    if (fs.existsSync(logoPath)) {
      const logo = await doc.embedPng(fs.readFileSync(logoPath));
      const logoSize = args.size === "A5" ? 54 : 72;
      const lx = args.size === "A5" ? 22 : 36;
      page.drawRectangle({ x: lx - 4, y: pageH - headerH / 2 - logoSize / 2 - 4, width: logoSize + 8, height: logoSize + 8, color: WHITE });
      page.drawImage(logo, { x: lx, y: pageH - headerH / 2 - logoSize / 2, width: logoSize, height: logoSize });
    }
  } catch {
    // logo optional
  }

  const titleY = pageH - (args.size === "A5" ? 54 : 68);
  const textX = args.size === "A5" ? 92 : 128;
  page.drawText("WANI'S CLUB LEVEL UP", { x: textX, y: titleY, size: args.size === "A5" ? 15 : 20, font: bold, color: BLACK });
  page.drawText("TRAIN  •  GROW  •  THRIVE", { x: textX, y: titleY - (args.size === "A5" ? 16 : 20), size: args.size === "A5" ? 8 : 10, font: bold, color: BLACK });
  page.drawText("Nashik", { x: textX, y: titleY - (args.size === "A5" ? 29 : 36), size: args.size === "A5" ? 7.5 : 8.5, font, color: BLACK });

  // Main title
  let y = pageH - headerH - (args.size === "A5" ? 40 : 60);
  const titleLines = wrap(args.title, bold, args.size === "A5" ? 24 : 32, pageW - 70);
  for (const line of titleLines) {
    centerText(page, line, y, bold, args.size === "A5" ? 24 : 32, BLACK, pageW);
    y -= args.size === "A5" ? 28 : 38;
  }
  y -= args.size === "A5" ? 4 : 8;
  const subLines = wrap(args.subtitle, font, args.size === "A5" ? 11 : 13, pageW - 110);
  for (const line of subLines) {
    centerText(page, line, y, font, args.size === "A5" ? 11 : 13, DARK, pageW);
    y -= args.size === "A5" ? 15 : 18;
  }

  // QR code
  const qrPng = await QRCode.toBuffer(args.url, { type: "png", width: 900, margin: 1, color: { dark: "#000000", light: "#ffffff" } });
  const qrImage = await doc.embedPng(qrPng);
  const qrSize = args.size === "A5" ? 200 : 280;
  const qrY = y - qrSize - 12;
  const qrX = (pageW - qrSize) / 2;
  page.drawRectangle({ x: qrX - 12, y: qrY - 12, width: qrSize + 24, height: qrSize + 24, borderColor: ORANGE, borderWidth: 2.5, color: WHITE });
  page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });

  // Scan label
  const scanY = qrY - 34;
  centerText(page, "SCAN THE QR CODE WITH YOUR PHONE", scanY, bold, args.size === "A5" ? 10.5 : 12.5, ORANGE, pageW);

  // URL
  let urlY = scanY - 24;
  const urlLines = wrap(args.url, font, args.size === "A5" ? 9 : 10.5, pageW - 70);
  for (const line of urlLines) {
    centerText(page, line, urlY, font, args.size === "A5" ? 9 : 10.5, GRAY, pageW);
    urlY -= args.size === "A5" ? 12 : 14;
  }

  // Footer
  const footerH = args.size === "A5" ? 38 : 48;
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: footerH, color: ORANGE });
  centerText(page, "TRAIN  •  GROW  •  THRIVE", footerH / 2 - 4, bold, args.size === "A5" ? 9 : 11, BLACK, pageW);
  centerText(page, "Wani's Club Level Up, Nashik", footerH / 2 - (args.size === "A5" ? 15 : 18), font, args.size === "A5" ? 7 : 8, BLACK, pageW);

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
