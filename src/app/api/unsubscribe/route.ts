import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

function htmlPage(title: string, message: string) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${title}</title></head><body style="font-family:Arial,sans-serif;background:#0a0a0a;color:#e4e4e7;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><div style="max-width:440px;padding:28px;border:1px solid #27272a;border-radius:16px;background:#111;text-align:center"><h1 style="margin:0 0 10px;font-size:20px;color:#ff9f43">${title}</h1><p style="margin:0;color:#a1a1aa;line-height:1.6">${message}</p></div></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function recordUnsubscribe(email: string, source: string) {
  const normalized = email.trim().toLowerCase();
  if (!isValidEmail(normalized)) return false;
  try {
    await callAppsScript({ action: "unsubscribeEmail", email: normalized, source });
  } catch {
    // still return 200 to avoid email client retries
  }
  return true;
}

export async function GET(request: NextRequest) {
  const email = String(request.nextUrl.searchParams.get("email") || "").trim();
  if (!email) {
    return htmlPage(
      "Unsubscribe",
      `To unsubscribe, reply to the email you received with &quot;UNSUBSCRIBE&quot;, or email <a href="mailto:levelup@dcoresystems.com?subject=Unsubscribe" style="color:#ff9f43">levelup@dcoresystems.com</a>.`
    );
  }
  if (!isValidEmail(email)) {
    return htmlPage("Invalid email", "The unsubscribe link is invalid or incomplete.");
  }
  await recordUnsubscribe(email, "link");
  return htmlPage("You have been unsubscribed", `${email} has been added to our unsubscribe list. You will no longer receive these emails.`);
}

export async function POST(request: NextRequest) {
  let email = String(request.nextUrl.searchParams.get("email") || "").trim();
  if (!email) {
    try {
      const contentType = request.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const body = await request.json();
        email = String(body?.email || "").trim();
      } else {
        const text = await request.text();
        const params = new URLSearchParams(text);
        email = String(params.get("email") || "").trim();
      }
    } catch {
      // ignore parse errors
    }
  }
  await recordUnsubscribe(email, "one-click");
  return NextResponse.json({ ok: true });
}
