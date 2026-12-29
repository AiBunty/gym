import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const envFile = path.join(root, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const APPS_SCRIPT_URL =
  process.env.APPS_SCRIPT_EXPORT_URL ||
  process.env.APPS_SCRIPT_CMS_URL ||
  "https://script.google.com/macros/s/AKfycbwiI4LM80w9ItJxI9B23orYhusiqfGWNMCRMnUR_KnujmkfS_xtHOFpID_w9vsMp0wL/exec";
const EXPORT_SECRET = process.env.EXPORT_SECRET || "";
const TURSO_DATABASE_URL = process.env.TURSO_DATABASE_URL || "libsql://levelup-aibunty.aws-ap-south-1.turso.io";
const TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || "";
const DRY_RUN = process.env.DRY_RUN === "1" || process.argv.includes("--dry-run");
const FORCE = process.env.FORCE === "1" || process.argv.includes("--force");

if (!EXPORT_SECRET) {
  console.error("Missing EXPORT_SECRET in .env.local (must match Apps Script Script Property EXPORT_SECRET).");
  process.exit(1);
}
if (!TURSO_AUTH_TOKEN && !DRY_RUN) {
  console.error("Missing TURSO_AUTH_TOKEN in .env.local.");
  process.exit(1);
}

function tableName(sheet) {
  return sheet.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
function q(ident) {
  return '"' + String(ident).replace(/"/g, '""') + '"';
}
function inferType(values) {
  const nonEmpty = values.filter((v) => v !== "" && v !== null && v !== undefined);
  if (!nonEmpty.length) return "TEXT";
  const allNum = nonEmpty.every((v) => typeof v === "number" || /^-?\d+(\.\d+)?$/.test(String(v).trim()));
  if (!allNum) return "TEXT";
  const allInt = nonEmpty.every((v) => /^-?\d+$/.test(String(v).trim()));
  return allInt ? "INTEGER" : "REAL";
}

async function fetchExport() {
  console.log("Fetching full export from Google Sheet via Apps Script...");
  const res = await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "exportAllData", secret: EXPORT_SECRET }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Apps Script HTTP ${res.status}`);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Apps Script returned non-JSON: " + text.slice(0, 200));
  }
  if (!data.ok) throw new Error(data.message || "Export failed. Is EXPORT_SECRET set in Apps Script Script Properties?");
  return data.sheets || {};
}

async function main() {
  const sheets = await fetchExport();
  const names = Object.keys(sheets);
  console.log(`Export received: ${names.length} sheets.`);

  if (DRY_RUN) {
    for (const name of names) {
      const payload = sheets[name];
      const rows = Array.isArray(payload?.rows) ? payload.rows : [];
      const headers = Array.isArray(payload?.headers) ? payload.headers : [];
      console.log(`[dry-run] ${name} -> ${tableName(name)}: ${rows.length} rows, ${headers.length} cols`);
    }
    return;
  }

  const client = createClient({ url: TURSO_DATABASE_URL, authToken: TURSO_AUTH_TOKEN });

  const existing = await client.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '_migration_meta'"
  );
  if (existing.rows.length > 0 && !FORCE) {
    console.error(
      `Turso database already has tables (${existing.rows.map((r) => r.name).join(", ")}). Re-run with --force to overwrite.`
    );
    process.exit(1);
  }

  await client.execute(
    "CREATE TABLE IF NOT EXISTS _migration_meta (sheet TEXT, table_name TEXT, row_count INTEGER, migrated_at TEXT)"
  );
  await client.execute("DELETE FROM _migration_meta");

  let totalRows = 0;
  let totalTables = 0;

  for (const sheet of names) {
    const payload = sheets[sheet] || {};
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    let headers = Array.isArray(payload.headers) ? payload.headers.slice() : [];
    if (headers.length === 0 && rows.length > 0) headers = Object.keys(rows[0]);
    if (headers.length === 0) {
      console.log(`- ${sheet}: skipped (no headers)`);
      continue;
    }
    const table = tableName(sheet);
    const colTypes = headers.map((h) => inferType(rows.map((r) => r[h])));

    await client.execute(`DROP TABLE IF EXISTS ${q(table)}`);
    const colDefs = headers.map((h, i) => `${q(h)} ${colTypes[i]}`).join(", ");
    await client.execute(`CREATE TABLE ${q(table)} (${colDefs})`);

    const chunkSize = 100;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => `(${headers.map(() => "?").join(",")})`).join(",");
      const args = [];
      for (const r of chunk) {
        for (let c = 0; c < headers.length; c++) {
          let v = r[headers[c]];
          if (v === undefined || v === null) {
            args.push(null);
          } else if (colTypes[c] !== "TEXT") {
            if (String(v).trim() === "") args.push(null);
            else args.push(Number(v));
          } else {
            args.push(String(v));
          }
        }
      }
      await client.execute({
        sql: `INSERT INTO ${q(table)} (${headers.map(q).join(",")}) VALUES ${placeholders}`,
        args,
      });
    }

    const indexCols = headers.filter((h) => /(_id|email|mobile|phone)$/i.test(h));
    for (const col of indexCols) {
      const idxName = `idx_${table}_${col}`.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 60);
      try {
        await client.execute(`CREATE INDEX IF NOT EXISTS ${q(idxName)} ON ${q(table)} (${q(col)})`);
      } catch {
        // ignore index creation errors
      }
    }

    await client.execute({
      sql: "INSERT INTO _migration_meta (sheet, table_name, row_count, migrated_at) VALUES (?,?,?,?)",
      args: [sheet, table, rows.length, new Date().toISOString()],
    });

    totalRows += rows.length;
    totalTables += 1;
    console.log(`OK ${sheet} -> ${table}: ${rows.length} rows`);
  }

  console.log(`\nMigration complete: ${totalTables} tables, ${totalRows} rows written to Turso.`);
  console.log("Note: sensitive sheets (Admin Credentials, Admin Users, Admin OTPs, Auth_OTP, User_Sessions, Idempotency_Keys) are excluded and the CMS email password is redacted.");
}

main().catch((err) => {
  console.error("Migration failed:", err.message || err);
  process.exit(1);
});
