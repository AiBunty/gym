type EvolutionConfig = { baseUrl: string; apiKey: string; instance: string };

function getConfig(): EvolutionConfig | null {
  const baseUrl = String(process.env.EVOLUTION_API_URL || "").trim().replace(/\/+$/, "");
  const apiKey = String(process.env.EVOLUTION_API_KEY || "").trim();
  const instance = String(process.env.EVOLUTION_INSTANCE || "").trim();
  if (!baseUrl || !apiKey || !instance) return null;
  return { baseUrl, apiKey, instance };
}

export function isWhatsAppConfigured(): boolean {
  return getConfig() !== null;
}

export function normalizeWhatsAppNumber(input: string): string {
  let digits = String(input || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return digits;
}

async function evolutionPost(path: string, body: Record<string, unknown>): Promise<{ ok: boolean; message: string; raw?: unknown }> {
  const cfg = getConfig();
  if (!cfg) return { ok: false, message: "WhatsApp API is not configured." };
  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.apiKey },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg =
        (data && typeof data === "object" && (data as Record<string, unknown>).message) ||
        (data && typeof data === "object" && (data as Record<string, unknown>).error) ||
        `WhatsApp API responded ${res.status}`;
      return { ok: false, message: String(msg), raw: data };
    }
    return { ok: true, message: "Sent on WhatsApp.", raw: data };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "WhatsApp API request failed." };
  }
}

export async function sendWhatsAppText(phone: string, text: string): Promise<{ ok: boolean; message: string; raw?: unknown }> {
  const cfg = getConfig();
  if (!cfg) return { ok: false, message: "WhatsApp API is not configured." };
  const number = normalizeWhatsAppNumber(phone);
  if (number.length < 10) return { ok: false, message: "Invalid phone number." };
  if (!text.trim()) return { ok: false, message: "Message is required." };
  return evolutionPost(`/message/sendText/${encodeURIComponent(cfg.instance)}`, { number, text });
}

export async function sendWhatsAppDocument(
  phone: string,
  opts: { fileName: string; mimetype: string; base64: string; caption?: string }
): Promise<{ ok: boolean; message: string; raw?: unknown }> {
  const cfg = getConfig();
  if (!cfg) return { ok: false, message: "WhatsApp API is not configured." };
  const number = normalizeWhatsAppNumber(phone);
  if (number.length < 10) return { ok: false, message: "Invalid phone number." };
  return evolutionPost(`/message/sendMedia/${encodeURIComponent(cfg.instance)}`, {
    number,
    mediatype: "document",
    mimetype: opts.mimetype,
    caption: opts.caption || "",
    media: opts.base64,
    fileName: opts.fileName,
  });
}

export type WhatsAppConnection = {
  configured: boolean;
  instance: string;
  state: string;
  qr?: string;
  pairingCode?: string;
  message?: string;
};

async function evolutionRequest(method: string, path: string, body?: Record<string, unknown>): Promise<{ status: number; data: unknown }> {
  const cfg = getConfig();
  if (!cfg) throw new Error("WhatsApp API is not configured.");
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", apikey: cfg.apiKey },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function extractState(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const rec = data as Record<string, unknown>;
  const instance = rec.instance as Record<string, unknown> | undefined;
  const state = rec.state ?? instance?.state ?? rec.connectionStatus;
  if (typeof state === "string") return state;
  return "";
}

export async function getWhatsAppStatus(): Promise<WhatsAppConnection> {
  const cfg = getConfig();
  if (!cfg) return { configured: false, instance: "", state: "not_configured", message: "Evolution API env vars are not set." };
  try {
    const res = await evolutionRequest("GET", `/instance/connectionState/${encodeURIComponent(cfg.instance)}`);
    if (res.status === 404) {
      return { configured: true, instance: cfg.instance, state: "not_created", message: "Instance not created yet." };
    }
    return { configured: true, instance: cfg.instance, state: extractState(res.data) || "unknown" };
  } catch (error) {
    return { configured: true, instance: cfg.instance, state: "error", message: error instanceof Error ? error.message : "Failed to check status." };
  }
}

export async function connectWhatsApp(): Promise<WhatsAppConnection> {
  const cfg = getConfig();
  if (!cfg) return { configured: false, instance: "", state: "not_configured", message: "Evolution API env vars are not set." };
  try {
    // Ensure instance exists (ignore errors if it already exists).
    await evolutionRequest("POST", "/instance/create", {
      instanceName: cfg.instance,
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
    }).catch(() => null);

    const res = await evolutionRequest("GET", `/instance/connect/${encodeURIComponent(cfg.instance)}`);
    const data = (res.data && typeof res.data === "object" ? res.data : {}) as Record<string, unknown>;
    const qr = String(data.base64 || data.qrcode || data.qr || "");
    const pairingCode = String(data.pairingCode || "");
    let state = extractState(data);
    if (!state || state === "unknown") {
      const st = await getWhatsAppStatus();
      state = st.state;
    }
    if (state === "open") return { configured: true, instance: cfg.instance, state: "open" };
    if (!qr && !pairingCode) {
      return { configured: true, instance: cfg.instance, state: state || "connecting", message: "No QR received from Evolution API. Check that the instance is created." };
    }
    return { configured: true, instance: cfg.instance, state: state || "connecting", qr: qr || undefined, pairingCode: pairingCode || undefined };
  } catch (error) {
    return { configured: true, instance: cfg.instance, state: "error", message: error instanceof Error ? error.message : "Failed to connect." };
  }
}

export async function logoutWhatsApp(): Promise<{ ok: boolean; message: string }> {
  const cfg = getConfig();
  if (!cfg) return { ok: false, message: "WhatsApp API is not configured." };
  try {
    const res = await evolutionRequest("DELETE", `/instance/logout/${encodeURIComponent(cfg.instance)}`);
    if (res.status >= 200 && res.status < 300) return { ok: true, message: "WhatsApp disconnected." };
    return { ok: false, message: `Evolution API responded ${res.status}` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Failed to disconnect." };
  }
}
