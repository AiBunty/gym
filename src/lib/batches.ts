import { defaultBatchTimings, normalizeCmsData, type BatchTimings } from "@/lib/cms";
import { getCmsDataFromTurso } from "@/lib/turso";

export function getActiveBatchLabels(batchTimings: BatchTimings | null | undefined): string[] {
  const bt = batchTimings || defaultBatchTimings;
  const out: string[] = [];
  const inactive = bt.inactiveTimings || {};
  for (const timing of bt.morning || []) {
    if (!inactive.morning?.[timing]) out.push(timing);
  }
  for (const timing of bt.evening || []) {
    if (!inactive.evening?.[timing]) out.push(timing);
  }
  return out;
}

export async function getPublicBatchTimings(): Promise<string[]> {
  try {
    const raw = await getCmsDataFromTurso();
    const cms = normalizeCmsData(raw);
    const labels = getActiveBatchLabels(cms.batchTimings);
    return labels.length > 0 ? labels : getActiveBatchLabels(defaultBatchTimings);
  } catch {
    return getActiveBatchLabels(defaultBatchTimings);
  }
}
