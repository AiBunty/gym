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
