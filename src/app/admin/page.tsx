"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AdminInstallApp from "@/components/AdminInstallApp";
import {
  Loader2, RefreshCw, Globe, Mail, QrCode, CalendarDays, Filter, Users, UserCheck, ClipboardList, MessageCircle, Phone,
} from "lucide-react";

type Summary = Record<string, unknown>;

async function adminAction<T = Record<string, unknown>>(token: string, action: string) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

const LINKS = [
  { href: "/admin/website", label: "Website CMS", desc: "Batch timings, LAP, popups, WhatsApp number, admin access", icon: Globe },
  { href: "/admin/email", label: "Email Settings", desc: "SMTP config and email templates", icon: Mail },
  { href: "/admin/forms", label: "Forms & QR", desc: "Enquiry & admission links and QR codes", icon: QrCode },
  { href: "/admin/events", label: "Events", desc: "Event forms, UPI payments and approvals", icon: CalendarDays },
  { href: "/admin/crm", label: "Lead CRM", desc: "Leads pipeline, notes & follow-ups", icon: Filter },
  { href: "/admin/members", label: "Members", desc: "Member pipeline, admissions & subscriptions", icon: Users },
  { href: "/admin/followup", label: "Follow Up", desc: "Call & WhatsApp members on break or discontinued", icon: Phone },
  { href: "/admin/attendance", label: "Attendance", desc: "Mark present/absent and send WhatsApp", icon: UserCheck },
  { href: "/admin/operations", label: "Operations Center", desc: "Leads, reports, shake approvals, packages, rules, audit", icon: ClipboardList },
  { href: "/admin/whatsapp", label: "WhatsApp", desc: "Connect WhatsApp Web via Evolution API", icon: MessageCircle },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [membership, setMembership] = useState<Summary | null>(null);
  const [leadCount, setLeadCount] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false); })
      .catch(() => router.push("/admin-login"));
  }, [router]);

  const load = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true); setMessage("");
    try {
      const [s, m, l] = await Promise.all([
        adminAction(t, "getDashboardSummary"),
        adminAction(t, "getMembershipSummary"),
        adminAction<{ leads?: unknown[] }>(t, "listLeads"),
      ]);
      setSummary(s); setMembership(m);
      setLeadCount(Array.isArray(l.leads) ? l.leads.length : 0);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (token && !checking) load(token); }, [token, checking, load]);

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  const inr = (n: unknown) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Dashboard</h1>
            <p className="text-sm text-zinc-400">Overview of Wani&apos;s Club Level Up admin.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <AdminInstallApp className="inline-flex items-center gap-2 rounded-xl border border-brand-orange/60 bg-brand-orange/10 px-4 py-2 text-sm font-semibold text-brand-orange hover:bg-brand-orange/20" />
            <button onClick={() => load(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Active Members", val: membership?.activeMembers ?? summary?.totalActiveMembers, href: "/admin/members" },
            { label: "On Break", val: membership?.onBreak, href: "/admin/followup" },
            { label: "Discontinued", val: membership?.discontinued, href: "/admin/followup" },
            { label: "Expiring Soon", val: membership?.expiringSoon, href: "/admin/members" },
            { label: "Active Subscriptions", val: membership?.activeSubscriptions, href: "/admin/members" },
            { label: "Total Revenue", val: inr(summary?.totalRevenue) },
            { label: "Total Leads", val: leadCount ?? "—", href: "/admin/crm" },
            { label: "Outstanding Fees", val: inr(membership?.outstanding), href: "/admin/members" },
          ].map((card) => {
            const inner = (
              <>
                <p className="text-xs uppercase tracking-wide text-zinc-300">{card.label}</p>
                <p className="mt-1 text-2xl font-bold text-white">{String(card.val ?? "-")}</p>
              </>
            );
            return card.href ? (
              <Link key={card.label} href={card.href} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 transition hover:border-brand-orange/60">
                {inner}
              </Link>
            ) : (
              <div key={card.label} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">{inner}</div>
            );
          })}
        </div>

        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Manage</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LINKS.map((l) => {
              const Icon = l.icon;
              return (
                <Link key={l.href} href={l.href} className="group rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 transition hover:border-brand-orange/60">
                  <p className="flex items-center gap-2 font-semibold text-white group-hover:text-brand-orange"><Icon size={18} /> {l.label}</p>
                  <p className="mt-1 text-xs text-zinc-400">{l.desc}</p>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
