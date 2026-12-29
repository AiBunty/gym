import { NextResponse } from "next/server";
import { getPackagesServer } from "@/lib/packagesServer";

export const dynamic = "force-dynamic";

export async function GET() {
  const packages = await getPackagesServer();
  return NextResponse.json(
    { ok: true, packages },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
  );
}
