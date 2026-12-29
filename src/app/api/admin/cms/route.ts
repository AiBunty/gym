import { NextResponse } from "next/server";
import { normalizeCmsData } from "@/lib/cms";
import { verifyAdminToken } from "@/lib/adminAuth";
import { saveCmsDataToTurso } from "@/lib/turso";

export const dynamic = "force-dynamic";

type SaveBody = {
  adminKey?: string;
  token?: string;
  data?: unknown;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SaveBody;
    const configuredAdminKey = process.env.ADMIN_PANEL_KEY;
    const keyAuthorized = Boolean(configuredAdminKey && body.adminKey && body.adminKey === configuredAdminKey);
    const tokenAuthorized = Boolean(body.token && verifyAdminToken(body.token).ok);
    if (!keyAuthorized && !tokenAuthorized) {
      return NextResponse.json({ ok: false, message: "Unauthorized. Provide a valid admin key or login token." }, { status: 401 });
    }
    const normalized = normalizeCmsData(body.data);
    const result = await saveCmsDataToTurso(normalized as unknown as Record<string, unknown>);
    return NextResponse.json({ ok: true, message: result.message, data: normalized }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Failed to save CMS data." },
      { status: 500 }
    );
  }
}
