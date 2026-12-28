import { NextRequest, NextResponse } from "next/server";
import { createAdminToken } from "@/lib/adminAuth";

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

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, message: "Username and password required" },
        { status: 400 }
      );
    }

    const appsScriptUrls = getAppsScriptUrls();
    if (appsScriptUrls.length === 0) {
      return NextResponse.json(
        { ok: false, message: "Apps Script auth URL is not configured" },
        { status: 500 }
      );
    }

    let lastError = "";

    for (const appsScriptUrl of appsScriptUrls) {
      try {
        const url = new URL(appsScriptUrl);
        url.searchParams.set("action", "validateAdmin");
        url.searchParams.set("username", String(username));
        url.searchParams.set("password", String(password));

        const response = await fetch(url.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "validateAdmin",
            username,
            password,
          }),
          cache: "no-store",
        });

        const text = await response.text();
        if (!response.ok) {
          lastError = `Auth endpoint failed with ${response.status}`;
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
          return NextResponse.json(
            { ok: false, message: result.message || "Invalid username or password" },
            { status: 401 }
          );
        }

        const token = createAdminToken(username);

        return NextResponse.json({
          ok: true,
          message: "Login successful",
          token,
        });
      } catch (innerError) {
        lastError = innerError instanceof Error ? innerError.message : "Authentication request failed";
      }
    }

    const fallbackUsername = process.env.ADMIN_FALLBACK_USERNAME;
    const fallbackPassword = process.env.ADMIN_FALLBACK_PASSWORD;
    const isFallbackAllowed =
      !!fallbackUsername &&
      !!fallbackPassword &&
      String(username).trim() === fallbackUsername &&
      String(password) === fallbackPassword;

    if (isFallbackAllowed) {
      const token = createAdminToken(username);
      return NextResponse.json({
        ok: true,
        message: "Login successful (fallback mode)",
        token,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        message: lastError || "Unable to validate admin credentials right now",
      },
      {
        status: 502,
      }
    );
  } catch (error) {
    console.error("Auth error:", error);
    return NextResponse.json(
      { ok: false, message: "Server error" },
      { status: 500 }
    );
  }
}
