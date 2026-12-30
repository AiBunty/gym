import { NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { applyTemplate, buildUnsubscribeHtml, buildUnsubscribeText, createTransporter, loadEmailConfigFromCms } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const verification = verifyAdminToken(payload.token);
    if (!verification.ok) {
      return NextResponse.json(
        {
          ok: false,
          message: verification.message,
        },
        { status: 401 }
      );
    }

    const { recipientEmails, subject, message, html, audienceSource } = payload;

    if (!recipientEmails || !Array.isArray(recipientEmails) || recipientEmails.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          message: "No recipient emails provided.",
        },
        { status: 400 }
      );
    }

    if (!subject || (!message && !html)) {
      return NextResponse.json(
        {
          ok: false,
          message: "Subject and message/html are required.",
        },
        { status: 400 }
      );
    }

    const { emailSettings } = await loadEmailConfigFromCms();
    const transporter = await createTransporter(emailSettings);

    const fromDisplay = emailSettings.fromName?.trim() || "Wani's Club Level Up";
    const fromEmail = emailSettings.fromEmail?.trim() || emailSettings.user;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "https://clublevelup.vercel.app";
    const baseText = applyTemplate(String(message || ""), {});
    const baseHtml = html ? applyTemplate(String(html), {}) : "";
    let lastMessageId = "";

    for (const rawTo of recipientEmails) {
      const to = String(rawTo || "").trim();
      if (!to) continue;
      const unsubUrl = `${siteUrl}/api/unsubscribe?email=${encodeURIComponent(to)}`;
      const unsubMailto = `mailto:${fromEmail}?subject=${encodeURIComponent("Unsubscribe")}`;
      const result = await transporter.sendMail({
        from: `${fromDisplay} <${fromEmail}>`,
        replyTo: fromEmail,
        to,
        subject,
        text: `${baseText}${buildUnsubscribeText(to, fromEmail)}`,
        html: baseHtml ? `${baseHtml}${buildUnsubscribeHtml(to, fromEmail)}` : undefined,
        headers: {
          "Auto-Submitted": "auto-generated",
          "X-Auto-Response-Suppress": "All",
          "List-Unsubscribe": `<${unsubMailto}>, <${unsubUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      lastMessageId = result.messageId || lastMessageId;
    }

    return NextResponse.json({
      ok: true,
      message: `Email sent to ${recipientEmails.length} recipient(s).`,
      details: {
        by: verification.payload.username,
        audience: audienceSource || "custom",
        recipientCount: recipientEmails.length,
        subject,
        messageId: lastMessageId,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Failed to send email.",
      },
      { status: 500 }
    );
  }
}
