import { NextResponse } from "next/server";
import { getPublicBatchTimings } from "@/lib/batches";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const batches = await getPublicBatchTimings();
    return NextResponse.json({ ok: true, batches });
  } catch {
    return NextResponse.json({ ok: true, batches: [] });
  }
}
