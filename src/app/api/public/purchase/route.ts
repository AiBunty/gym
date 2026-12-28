import { NextRequest, NextResponse } from "next/server";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const type = String(body.type || "").toLowerCase();
    const actionMap: Record<string, string> = {
      workout: "createWorkoutPurchase",
      nutrition: "createNutritionPurchase",
      combo: "createComboPurchase",
    };
    const action = actionMap[type];
    if (!action) {
      return NextResponse.json({ ok: false, message: "Invalid purchase type." }, { status: 400 });
    }
    const result = await callAppsScript({ action, ...body });
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: String(result.data.message || "Purchase failed.") }, { status: result.status });
    }
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("Purchase error:", error);
    return NextResponse.json({ ok: false, message: "Server error" }, { status: 500 });
  }
}
