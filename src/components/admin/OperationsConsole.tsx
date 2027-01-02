"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import AdminConsole from "@/components/admin/AdminConsole";
import { TableToolbar, useTablePagination } from "@/components/admin/TableControls";

export type OperationsTab = "dashboard" | "trial" | "payment" | "pt" | "reports" | "lapReports" | "shakeApprovals" | "packages" | "rules" | "audit";

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

export default function OperationsConsole({ tab }: { tab: OperationsTab }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [requests, setRequests] = useState<Record<string, unknown>[]>([]);
  const [packages, setPackages] = useState<Record<string, unknown>[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const packagesPager = useTablePagination(
    packages,
    (p) => [p.package_id, p.package_name, p.package_type].join(" "),
    50
  );
  const auditPager = useTablePagination(
    auditLogs,
    (l) => [l.created_at, l.actor_id, l.action, l.entity_type, l.entity_id, l.reason].join(" "),
    50
  );

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) {
      router.push("/admin-login");
      return;
    }
    setToken(stored);
    fetch("/api/admin/auth/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: stored }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false);
      })
      .catch(() => router.push("/admin-login"))
      ;
  }, [router]);

  const loadTab = useCallback(
    async (which: OperationsTab, t: string) => {
      if (!t) return;
      setLoading(true);
      setMessage("");
      try {
        if (which === "dashboard") {
          const d = await adminAction(t, "getDashboardSummary");
          if (d.ok === false) setMessage(d.message || "Failed");
          else setSummary(d);
        } else if (which === "shakeApprovals") {
          const d = await adminAction<{ requests?: Record<string, unknown>[] }>(t, "listShakeRequests", { status: "PENDING" });
          setRequests(Array.isArray(d.requests) ? d.requests : []);
        } else if (which === "packages") {
          const d = await adminAction<{ packages?: Record<string, unknown>[] }>(t, "listPackagesAdmin");
          setPackages(Array.isArray(d.packages) ? d.packages : []);
        } else if (which === "audit") {
          const d = await adminAction<{ logs?: Record<string, unknown>[] }>(t, "getAuditLogs");
          setAuditLogs(Array.isArray(d.logs) ? d.logs : []);
        }
      } catch {
        setMessage("Network error.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (token && !checking) loadTab(tab, token);
  }, [tab, token, checking, loadTab]);

  const approve = async (requestId: string) => {
    const d = await adminAction(token, "approveShakeRequest", { requestId, approvedBy: "admin" });
    setMessage(d.message || (d.ok ? "Approved." : "Failed."));
    loadTab("shakeApprovals", token);
  };

  const reject = async (requestId: string) => {
    const reason = (rejectReason[requestId] || "").trim();
    if (!reason) {
      setMessage("Enter a rejection reason first.");
      return;
    }
    const d = await adminAction(token, "rejectShakeRequest", { requestId, reason, rejectedBy: "admin" });
    setMessage(d.message || (d.ok ? "Rejected." : "Failed."));
    loadTab("shakeApprovals", token);
  };

  const updatePackagePrice = async (pkg: Record<string, unknown>, patch: Record<string, unknown>) => {
    const merged = { ...pkg, ...patch };
    if (Number(merged.final_price) < 0 || Number(merged.regular_price) < 0) {
      setMessage("Prices cannot be negative.");
      return;
    }
    const d = await adminAction(token, "savePackage", { package: merged });
    setMessage(d.message || (d.ok ? "Package saved." : "Failed."));
    loadTab("packages", token);
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="animate-spin" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Operations Center</h1>
            <p className="text-sm text-zinc-400">Members, subscriptions, approvals and pricing.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => loadTab(tab, token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Reload
            </button>
          </div>
        </header>

        {message && <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div>}

        {loading && <div className="flex items-center gap-2 text-sm text-zinc-400"><Loader2 size={16} className="animate-spin" /> Loading...</div>}

        {tab === "dashboard" && summary && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Active Members", summary.totalActiveMembers],
              ["Active Workouts", summary.activeWorkoutMemberships],
              ["Active Shake Subscriptions", summary.activeShakeSubscriptions],
              ["Shakes Sold", summary.totalShakesSold],
              ["Shakes Consumed", summary.totalShakesConsumed],
              ["Remaining Credits", summary.totalRemainingShakes],
              ["Served Today", summary.shakesServedToday],
              ["Expiring Workouts (7d)", summary.expiringWorkoutMemberships],
              ["Expiring Shake Subs (7d)", summary.expiringShakeSubscriptions],
              ["Workout Revenue", summary.workoutRevenue],
              ["Nutrition Revenue", summary.nutritionRevenue],
              ["Total Revenue", summary.totalRevenue],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="text-xs uppercase tracking-wide text-zinc-300">{String(label)}</p>
                <p className="mt-1 text-2xl font-bold text-white">{typeof val === "number" && /Revenue/.test(String(label)) ? `₹${val.toLocaleString("en-IN")}` : String(val ?? "-")}</p>
              </div>
            ))}
          </div>
        )}

        {(tab === "trial" || tab === "payment" || tab === "pt" || tab === "reports" || tab === "lapReports") ? (
          <AdminConsole panel="reports" controlledTab={tab} embedded />
        ) : null}

        {tab === "shakeApprovals" && (
          <div className="space-y-3">
            {requests.length === 0 && <p className="text-sm text-zinc-400">No pending shake requests.</p>}
            {requests.map((r) => (
              <div key={String(r.request_id)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{String(r.request_id)} · {String(r.member_name || r.member_id)}</p>
                    <p className="text-xs text-zinc-400">Card {String(r.card_number)} · Qty {String(r.requested_quantity)} · Remaining {String(r.remaining_shakes)} · {String(r.requested_at)}</p>
                  </div>
                  <button onClick={() => approve(String(r.request_id))} className="rounded-lg bg-brand-orange px-3 py-2 text-sm font-bold text-black">Approve &amp; Deduct</button>
                </div>
                <div className="mt-3 flex gap-2">
                  <input value={rejectReason[String(r.request_id)] || ""} onChange={(e) => setRejectReason((prev) => ({ ...prev, [String(r.request_id)]: e.target.value }))} placeholder="Rejection reason" className="flex-1 rounded-lg border border-zinc-700 bg-black px-3 py-2 text-sm" />
                  <button onClick={() => reject(String(r.request_id))} className="rounded-lg border border-red-500/60 px-3 py-2 text-sm font-semibold text-red-300">Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "packages" && (
          <div className="space-y-2">
            <TableToolbar
              query={packagesPager.query}
              onQueryChange={packagesPager.setQuery}
              pageSize={packagesPager.pageSize}
              onPageSizeChange={packagesPager.setPageSize}
              page={packagesPager.page}
              totalPages={packagesPager.totalPages}
              total={packagesPager.total}
              onPrev={() => packagesPager.setPage(Math.max(1, packagesPager.page - 1))}
              onNext={() => packagesPager.setPage(Math.min(packagesPager.totalPages, packagesPager.page + 1))}
              placeholder="Search packages (ID, name, type)..."
            />
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <p className="p-3 text-xs text-zinc-400">Edit prices &amp; validity directly in the Packages sheet. Changes apply to new purchases only; existing purchases keep their pricing snapshot.</p>
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-400">
                <tr><th className="p-3">ID</th><th className="p-3">Name</th><th className="p-3">Type</th><th className="p-3">Regular</th><th className="p-3">Final Price</th><th className="p-3">Validity Days</th><th className="p-3">Active</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody>
                {packagesPager.paged.map((p) => (
                  <PackageRow key={String(p.package_id)} pkg={p} onSave={updatePackagePrice} />
                ))}
              </tbody>
            </table>
          </div>
          </div>
        )}

        {tab === "rules" && <RulesPublisher token={token} onMessage={setMessage} />}

        {tab === "audit" && (
          <div className="space-y-2">
            <TableToolbar
              query={auditPager.query}
              onQueryChange={auditPager.setQuery}
              pageSize={auditPager.pageSize}
              onPageSizeChange={auditPager.setPageSize}
              page={auditPager.page}
              totalPages={auditPager.totalPages}
              total={auditPager.total}
              onPrev={() => auditPager.setPage(Math.max(1, auditPager.page - 1))}
              onNext={() => auditPager.setPage(Math.min(auditPager.totalPages, auditPager.page + 1))}
              placeholder="Search audit logs (actor, action, entity, reason)..."
            />
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-400">
                <tr><th className="p-3">Time</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Entity</th><th className="p-3">Reason</th></tr>
              </thead>
              <tbody>
                {auditPager.paged.map((l, i) => (
                  <tr key={i} className="border-t border-zinc-800">
                    <td className="p-3">{String(l.created_at)}</td>
                    <td className="p-3">{String(l.actor_id)}</td>
                    <td className="p-3">{String(l.action)}</td>
                    <td className="p-3">{String(l.entity_type)} {String(l.entity_id)}</td>
                    <td className="p-3">{String(l.reason)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        )}
      </div>
    </main>
  );
}

function PackageRow({ pkg, onSave }: { pkg: Record<string, unknown>; onSave: (p: Record<string, unknown>, patch: Record<string, unknown>) => void }) {
  const [name, setName] = useState(String(pkg.package_name ?? ""));
  const [regular, setRegular] = useState(String(pkg.regular_price ?? ""));
  const [price, setPrice] = useState(String(pkg.final_price ?? ""));
  const [validityDays, setValidityDays] = useState(String(pkg.validity_days ?? "0"));
  const [active, setActive] = useState(String(pkg.active) === "false" ? false : true);
  return (
    <tr className="border-t border-zinc-800">
      <td className="p-3">{String(pkg.package_id)}</td>
      <td className="p-3">
        <input value={name} onChange={(e) => setName(e.target.value)} className="w-44 rounded-lg border border-zinc-700 bg-black px-2 py-1 text-sm" />
      </td>
      <td className="p-3">{String(pkg.package_type)}</td>
      <td className="p-3">
        <input value={regular} onChange={(e) => setRegular(e.target.value)} inputMode="numeric" className="w-24 rounded-lg border border-zinc-700 bg-black px-2 py-1 text-sm" />
      </td>
      <td className="p-3">
        <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className="w-24 rounded-lg border border-zinc-700 bg-black px-2 py-1 text-sm" />
      </td>
      <td className="p-3">
        <input value={validityDays} onChange={(e) => setValidityDays(e.target.value)} inputMode="numeric" title="0 = use duration months/days; >0 = fixed validity days" className="w-20 rounded-lg border border-zinc-700 bg-black px-2 py-1 text-sm" />
      </td>
      <td className="p-3">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Active" />
      </td>
      <td className="p-3">
        <button
          onClick={() =>
            onSave(pkg, {
              package_name: name,
              regular_price: Number(regular),
              final_price: Number(price),
              validity_days: Number(validityDays || 0),
              active: active ? "true" : "false",
            })
          }
          className="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-black"
        >
          Save
        </button>
      </td>
    </tr>
  );
}

function RulesPublisher({ token, onMessage }: { token: string; onMessage: (m: string) => void }) {
  const [policyType, setPolicyType] = useState("workout");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);

  const publish = async () => {
    if (!content.trim()) {
      onMessage("Enter rule content (one rule per line).");
      return;
    }
    setBusy(true);
    try {
      const lines = content.split("\n").map((s) => s.trim()).filter(Boolean);
      const res = await adminAction(token, "publishPolicy", { policyType, content: JSON.stringify(lines), publishedBy: "admin" });
      onMessage(res.ok ? `Published ${policyType} rules (v${res.version}).` : (res.message || "Failed to publish."));
      if (res.ok) setContent("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <h2 className="text-lg font-bold">Publish Rules (creates a new version)</h2>
      <select value={policyType} onChange={(e) => setPolicyType(e.target.value)} className="mt-3 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm">
        <option value="workout">Workout Membership Rules</option>
        <option value="nutrition">Nutrition Subscription Rules</option>
        <option value="etiquette">Gym Etiquette</option>
      </select>
      <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6} placeholder="One rule per line..." className="mt-3 w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm" />
      <button onClick={publish} disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black disabled:opacity-60">
        {busy ? <Loader2 size={16} className="animate-spin" /> : null} Publish Rules
      </button>
    </div>
  );
}
