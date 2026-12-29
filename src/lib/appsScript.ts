import { tryTursoAction } from "@/lib/turso";

const FALLBACK_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbwiI4LM80w9ItJxI9B23orYhusiqfGWNMCRMnUR_KnujmkfS_xtHOFpID_w9vsMp0wL/exec";

export function getAppsScriptUrls(): string[] {
  const directUrls = [
    process.env.APPS_SCRIPT_CMS_WRITE_URL,
    process.env.APPS_SCRIPT_CMS_URL,
    process.env.APPS_SCRIPT_FORM_URL,
  ].filter(Boolean) as string[];

  const deploymentId = process.env.NEXT_PUBLIC_APPSCRIPT_DEPLOYMENT_ID;
  const deploymentUrl = deploymentId
    ? `https://script.google.com/macros/s/${deploymentId}/exec`
    : null;

  return Array.from(
    new Set([...directUrls, ...(deploymentUrl ? [deploymentUrl] : []), FALLBACK_APPS_SCRIPT_URL])
  );
}

export function looksLikeHtml(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html");
}

export async function callAppsScript(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  // Route supported "hot path" actions to Turso (LibSQL) when configured.
  const tursoResult = await tryTursoAction(payload);
  if (tursoResult) {
    // Keep the Google Sheet Packages copy in sync for purchase flows still on Apps Script.
    if (payload && payload.action === "savePackage" && tursoResult.ok && (tursoResult.data as { ok?: boolean }).ok) {
      try {
        await callAppsScriptDirect(payload);
      } catch {
        // best-effort sync
      }
    }
    return tursoResult;
  }
  return callAppsScriptDirect(payload);
}

export async function callAppsScriptDirect(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const urls = getAppsScriptUrls();
  let lastError = "";

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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

      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        lastError = "Invalid JSON response from Apps Script";
        continue;
      }

      return { ok: true, status: 200, data };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Apps Script request failed";
    }
  }

  return { ok: false, status: 502, data: { ok: false, message: lastError || "Apps Script unavailable" } };
}
