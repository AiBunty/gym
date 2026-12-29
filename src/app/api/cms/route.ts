import { NextResponse } from "next/server";
import { normalizeCmsData } from "@/lib/cms";
import { getCmsDataFromTurso } from "@/lib/turso";

export const dynamic = "force-dynamic";

function hasCmsValues(raw: Record<string, unknown> | null): boolean {
  if (!raw || typeof raw !== "object") return false;
  const cmsKeys = [
    "pricingPlans",
    "batchTimings",
    "featuredEvent",
    "lapPlans",
    "personalTraining",
    "emailSettings",
    "emailTemplates",
    "trialPromo",
    "whatsappNumber",
    "lapRegistrationEnabled",
  ];
  return cmsKeys.some((key) => {
    const value = raw[key];
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") return Object.keys(value as Record<string, unknown>).length > 0;
    return value !== undefined && value !== null && value !== "";
  });
}

export async function GET() {
  try {
    const payload = await getCmsDataFromTurso();
    const data = normalizeCmsData(payload);
    return NextResponse.json(
      {
        ok: payload !== null,
        configured: payload !== null,
        usingDefaults: !payload || !hasCmsValues(payload),
        data,
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        usingDefaults: true,
        message: error instanceof Error ? error.message : "Failed to load CMS data.",
        data: normalizeCmsData(null),
      },
      { status: 200 }
    );
  }
}
