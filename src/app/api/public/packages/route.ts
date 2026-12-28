import { NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await callAppsScript({ action: "getPackages" });
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: "Unable to load packages." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, packages: result.data.packages || [] });
}
