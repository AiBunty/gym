import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";

const getAppsScriptUrls = () => {
  const directUrls = [
    process.env.APPS_SCRIPT_CMS_WRITE_URL,
    process.env.APPS_SCRIPT_CMS_URL,
  ].filter(Boolean) as string[];

  const deploymentId = process.env.NEXT_PUBLIC_APPSCRIPT_DEPLOYMENT_ID;
  const deploymentUrl = deploymentId
    ? `https://script.google.com/macros/s/${deploymentId}/exec`
    : null;

  return Array.from(new Set([...directUrls, ...(deploymentUrl ? [deploymentUrl] : [])]));
};

function looksLikeHtml(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html");
}

type AddAdminBody = {
  token?: string;
  email?: string;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as AddAdminBody;
    const token = String(body.token || "");
    const email = String(body.email || "").trim().toLowerCase();

    if (!token) {
      return NextResponse.json({ ok: false, message: "Token required" }, { status: 401 });
    }

    const verification = verifyAdminToken(token);
    if (!verification.ok) {
      return NextResponse.json({ ok: false, message: verification.message }, { status: 401 });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ ok: false, message: "A valid email is required" }, { status: 400 });
    }

    const appsScriptUrls = getAppsScriptUrls();
    if (appsScriptUrls.length === 0) {
      return NextResponse.json(
        { ok: false, message: "Apps Script URL is not configured" },
        { status: 500 }
      );
    }

    let lastError = "";

    for (const appsScriptUrl of appsScriptUrls) {
      try {
        const response = await fetch(appsScriptUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "addAdminUser", email }),
          cache: "no-store",
        });

        const text = await response.text();
        if (!response.ok) {
          lastError = `Apps Script failed with ${response.status}`;
          continue;
        }
        if (looksLikeHtml(text)) {
          lastError = "Apps Script returned HTML instead of JSON";
          continue;
        }

        let result: { ok?: boolean; message?: string } = {};
        try {
          result = JSON.parse(text);
        } catch {
          lastError = "Invalid JSON response from Apps Script";
          continue;
        }

        if (!result.ok) {
          lastError = result.message || "Failed to add admin";
          continue;
        }

        return NextResponse.json({ ok: true, message: result.message || "Admin added." });
      } catch (innerError) {
        lastError = innerError instanceof Error ? innerError.message : "Failed to add admin";
      }
    }

    return NextResponse.json({ ok: false, message: lastError || "Failed to add admin" }, { status: 502 });
  } catch (error) {
    console.error("Add admin error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
