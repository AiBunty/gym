import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: { slug: string } | Promise<{ slug: string }> }) {
  try {
    const resolvedParams = await Promise.resolve(context.params);
    const slug = String(resolvedParams?.slug || "").trim();
    const result = await callAppsScript({ action: "getPublicEvent", slug });
    if (!result.ok) return NextResponse.json({ ok: false, message: "Unable to load event." }, { status: 502 });
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Public event error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
