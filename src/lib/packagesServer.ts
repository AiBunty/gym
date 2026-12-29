import { callAppsScript } from "@/lib/appsScript";
import { defaultPackages } from "@/lib/defaultPackages";

type PackageRow = Record<string, unknown>;

let cache: { ts: number; packages: PackageRow[] } | null = null;
const TTL_MS = 5 * 60 * 1000;

export async function getPackagesServer(): Promise<PackageRow[]> {
  if (cache && Date.now() - cache.ts < TTL_MS) {
    return cache.packages;
  }

  try {
    const result = await callAppsScript({ action: "getPackages" });
    const pkgs = result.ok && Array.isArray(result.data.packages) ? (result.data.packages as PackageRow[]) : [];
    if (pkgs.length > 0) {
      cache = { ts: Date.now(), packages: pkgs };
      return pkgs;
    }
  } catch {
    // fall through to cache/defaults
  }

  return cache?.packages ?? (defaultPackages as unknown as PackageRow[]);
}
