import { tryTursoAction } from "@/lib/turso";

export async function callAppsScript(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const result = await tryTursoAction(payload);
  if (result) return result;
  return {
    ok: false,
    status: 400,
    data: { ok: false, message: `Unsupported action: ${String(payload?.action || "")}` },
  };
}
