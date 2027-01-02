"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, RefreshCw, Download, CalendarDays, QrCode, Copy, ExternalLink, X } from "lucide-react";
import { TableToolbar, useTablePagination } from "@/components/admin/TableControls";

type EventRow = {
  event_id: string;
  slug: string;
  title: string;
  description?: string;
  event_date?: string;
  event_time?: string;
  venue?: string;
  price?: number | string;
  upi_id?: string;
  upi_payee_name?: string;
  upi_note?: string;
  capacity?: number | string;
  active?: string;
  registration_count?: number;
  pending_count?: number;
  approved_count?: number;
};

type RegRow = {
  registration_id: string;
  event_id: string;
  full_name: string;
  mobile: string;
  email?: string;
  quantity?: number | string;
  amount?: number | string;
  payment_status: string;
  payment_reference?: string;
  payment_note?: string;
  rejection_reason?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at?: string;
};

async function adminAction<T = Record<string, unknown>>(token: string, action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, ...payload }),
  });
  return (await res.json()) as T & { ok?: boolean; message?: string };
}

const emptyForm = {
  title: "",
  slug: "",
  description: "",
  event_date: "",
  event_time: "",
  venue: "",
  price: "500",
  upi_id: "",
  upi_payee_name: "",
  upi_note: "",
  capacity: "0",
  active: true,
};

export default function AdminEventsPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [origin, setOrigin] = useState("");
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [regs, setRegs] = useState<RegRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [qrEvent, setQrEvent] = useState<EventRow | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    const stored = localStorage.getItem("admin_token");
    if (!stored) { router.push("/admin-login"); return; }
    setToken(stored);
    fetch("/api/admin/auth/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: stored }) })
      .then((r) => r.json()).then((d) => { if (!d?.ok) { localStorage.removeItem("admin_token"); router.push("/admin-login"); return; } setChecking(false); })
      .catch(() => router.push("/admin-login"));
  }, [router]);

  const loadEvents = useCallback(async (t: string) => {
    if (!t) return;
    setLoading(true);
    try {
      const d = await adminAction<{ events?: EventRow[] }>(t, "listEvents");
      const list = Array.isArray(d.events) ? d.events : [];
      setEvents(list);
      if (!selectedEventId && list.length > 0) setSelectedEventId(list[0].event_id);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  }, [selectedEventId]);

  const loadRegs = useCallback(async (t: string, eventId: string, status: string) => {
    if (!t || !eventId) { setRegs([]); return; }
    try {
      const d = await adminAction<{ registrations?: RegRow[] }>(t, "listEventRegistrations", { eventId, status: status === "ALL" ? undefined : status });
      setRegs(Array.isArray(d.registrations) ? d.registrations : []);
    } catch { setRegs([]); }
  }, []);

  useEffect(() => { if (token && !checking) loadEvents(token); }, [token, checking, loadEvents]);
  useEffect(() => { if (token && !checking) loadRegs(token, selectedEventId, statusFilter); }, [token, checking, selectedEventId, statusFilter, loadRegs]);

  const regsPager = useTablePagination(
    regs,
    (r) => [r.registration_id, r.full_name, r.mobile, r.email, r.payment_reference, r.payment_status].join(" "),
    50
  );

  const openCreate = () => {
    setEditingId("");
    setForm({ ...emptyForm });
    setError("");
    setShowForm(true);
  };

  const openEdit = (ev: EventRow) => {
    setEditingId(ev.event_id);
    setForm({
      title: ev.title || "", slug: ev.slug || "", description: ev.description || "", event_date: ev.event_date || "", event_time: ev.event_time || "",
      venue: ev.venue || "", price: String(ev.price ?? ""), upi_id: ev.upi_id || "", upi_payee_name: ev.upi_payee_name || "", upi_note: ev.upi_note || "",
      capacity: String(ev.capacity ?? "0"), active: String(ev.active) !== "false",
    });
    setError("");
    setShowForm(true);
  };

  const saveEvent = async () => {
    setError("");
    if (!form.title.trim()) return setError("Event title is required.");
    if (!form.price || Number(form.price) <= 0) return setError("Price must be greater than 0.");
    if (!form.upi_id.trim() || !form.upi_payee_name.trim()) return setError("UPI ID and payee name are required.");
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(), slug: form.slug.trim() || undefined, description: form.description, event_date: form.event_date, event_time: form.event_time,
        venue: form.venue, price: Number(form.price), upi_id: form.upi_id.trim(), upi_payee_name: form.upi_payee_name.trim(), upi_note: form.upi_note,
        capacity: Number(form.capacity || 0), active: form.active ? "true" : "false",
      };
      const d = editingId
        ? await adminAction(token, "updateEvent", { event_id: editingId, ...payload })
        : await adminAction(token, "createEvent", payload);
      if (d.ok === false) { setError(d.message || "Failed to save event."); return; }
      setShowForm(false);
      setMessage(editingId ? "Event updated." : "Event created.");
      await loadEvents(token);
    } catch { setError("Network error."); }
    finally { setSaving(false); }
  };

  const removeEvent = async (ev: EventRow) => {
    if (!window.confirm(`Delete event "${ev.title}" and all its registrations?`)) return;
    const d = await adminAction(token, "deleteEvent", { event_id: ev.event_id });
    setMessage(d.message || (d.ok ? "Event deleted." : "Failed."));
    if (selectedEventId === ev.event_id) setSelectedEventId("");
    await loadEvents(token);
  };

  const toggleActive = async (ev: EventRow) => {
    const nextActive = String(ev.active) === "false" ? "true" : "false";
    const d = await adminAction(token, "updateEvent", { event_id: ev.event_id, active: nextActive });
    setMessage(d.message || (d.ok ? "Event updated." : "Failed."));
    await loadEvents(token);
  };

  const approve = async (reg: RegRow) => {
    setLoading(true); setMessage("");
    try {
      const res = await fetch("/api/admin/events/approve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, registrationId: reg.registration_id }),
      });
      const d = await res.json();
      setMessage(d?.ok ? "Payment approved and registration confirmed." : d?.message || "Failed to approve.");
      await loadRegs(token, selectedEventId, statusFilter);
      await loadEvents(token);
    } catch { setMessage("Network error."); }
    finally { setLoading(false); }
  };

  const reject = async (reg: RegRow) => {
    const reason = window.prompt("Rejection reason:", "Payment not received");
    if (reason === null) return;
    if (!reason.trim()) { setMessage("Rejection reason is required."); return; }
    const d = await adminAction(token, "rejectEventRegistration", { registrationId: reg.registration_id, reason: reason.trim(), reviewedBy: "admin" });
    setMessage(d.message || (d.ok ? "Registration rejected." : "Failed."));
    await loadRegs(token, selectedEventId, statusFilter);
    await loadEvents(token);
  };

  const exportRegs = async () => {
    if (!selectedEventId) return;
    try {
      const res = await fetch("/api/admin/events-export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, eventId: selectedEventId }) });
      if (!res.ok) { setMessage("Export failed."); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `event-registrations-${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch { setMessage("Export failed."); }
  };

  const copyLink = async (url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white"><Loader2 className="animate-spin" /></main>;

  const selectedEvent = events.find((e) => e.event_id === selectedEventId) || null;
  const field = "w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange";
  const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300";

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Events</h1>
            <p className="text-sm text-zinc-400">Create event forms, collect UPI payments and approve registrations.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black hover:brightness-110"><Plus size={16} /> New Event</button>
            <button onClick={() => loadEvents(token)} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
            </button>
          </div>
        </header>

        {message ? <div className="rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2 text-sm text-brand-orange">{message}</div> : null}

        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-300">
              <tr><th className="p-3">Event</th><th className="p-3">Date &amp; Time</th><th className="p-3">Venue</th><th className="p-3">Price</th><th className="p-3">Registrations</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center text-zinc-400">{loading ? "Loading..." : "No events yet."}</td></tr>
              ) : events.map((ev) => (
                <tr key={ev.event_id} className={`border-t border-zinc-800 ${selectedEventId === ev.event_id ? "bg-brand-orange/5" : ""}`}>
                  <td className="p-3"><p className="font-semibold text-white">{ev.title}</p><p className="text-xs text-zinc-400">{ev.event_id} · /events/{ev.slug}</p></td>
                  <td className="p-3">{ev.event_date} {ev.event_time}</td>
                  <td className="p-3">{ev.venue}</td>
                  <td className="p-3">₹{Number(ev.price || 0).toLocaleString("en-IN")}</td>
                  <td className="p-3">{Number(ev.registration_count || 0)} <span className="text-xs text-amber-300">({Number(ev.pending_count || 0)} pending)</span></td>
                  <td className="p-3">{String(ev.active) === "false" ? <span className="text-zinc-400">Closed</span> : <span className="text-emerald-300">Active</span>}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      <button onClick={() => setSelectedEventId(ev.event_id)} className="rounded-lg bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100">Registrations</button>
                      <button onClick={() => openEdit(ev)} className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-200">Edit</button>
                      <button onClick={() => setQrEvent(ev)} className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-200"><QrCode size={12} /> QR</button>
                      <button onClick={() => toggleActive(ev)} className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-200">{String(ev.active) === "false" ? "Enable" : "Disable"}</button>
                      <button onClick={() => removeEvent(ev)} className="rounded-lg border border-red-500/60 px-2 py-1 text-xs text-red-300">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedEvent ? (
          <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Registrations — {selectedEvent.title}</h2>
                <p className="text-xs text-zinc-400">Verify the UPI receipt / UTR in your bank app, then approve.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((st) => (
                  <button key={st} onClick={() => setStatusFilter(st)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${statusFilter === st ? "bg-brand-orange text-black" : "border border-zinc-700 text-zinc-200"}`}>{st}</button>
                ))}
                <button onClick={exportRegs} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-200"><Download size={13} /> Export Excel</button>
              </div>
            </div>

            <TableToolbar
              query={regsPager.query}
              onQueryChange={regsPager.setQuery}
              pageSize={regsPager.pageSize}
              onPageSizeChange={regsPager.setPageSize}
              page={regsPager.page}
              totalPages={regsPager.totalPages}
              total={regsPager.total}
              onPrev={() => regsPager.setPage(Math.max(1, regsPager.page - 1))}
              onNext={() => regsPager.setPage(Math.min(regsPager.totalPages, regsPager.page + 1))}
              placeholder="Search registrations (name, mobile, UTR, reg ID)..."
            />
            <div className="overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full text-sm">
                <thead className="bg-zinc-900/60 text-left text-xs uppercase text-zinc-300">
                  <tr><th className="p-3">Reg ID</th><th className="p-3">Name</th><th className="p-3">Mobile</th><th className="p-3">Qty</th><th className="p-3">Amount</th><th className="p-3">UTR / Ref</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
                </thead>
                <tbody>
                  {regsPager.paged.length === 0 ? (
                    <tr><td colSpan={8} className="p-5 text-center text-zinc-400">No registrations for this filter.</td></tr>
                  ) : regsPager.paged.map((r) => (
                    <tr key={r.registration_id} className="border-t border-zinc-800">
                      <td className="p-3 font-mono text-xs">{r.registration_id}</td>
                      <td className="p-3"><p className="font-semibold text-white">{r.full_name}</p><p className="text-xs text-zinc-400">{r.email}</p></td>
                      <td className="p-3">{r.mobile}</td>
                      <td className="p-3">{r.quantity}</td>
                      <td className="p-3">₹{Number(r.amount || 0).toLocaleString("en-IN")}</td>
                      <td className="p-3 font-mono text-xs">{r.payment_reference || "—"}</td>
                      <td className="p-3">
                        <span className={r.payment_status === "APPROVED" ? "font-bold text-emerald-300" : r.payment_status === "REJECTED" ? "font-bold text-red-300" : "font-bold text-amber-300"}>{r.payment_status}</span>
                        {r.rejection_reason ? <p className="text-xs text-zinc-400">{r.rejection_reason}</p> : null}
                      </td>
                      <td className="p-3">
                        {r.payment_status === "PENDING" ? (
                          <div className="flex flex-wrap gap-1">
                            <button onClick={() => approve(r)} className="rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-bold text-black">Approve Payment</button>
                            <button onClick={() => reject(r)} className="rounded-lg border border-red-500/60 px-2.5 py-1 text-xs font-semibold text-red-300">Reject</button>
                          </div>
                        ) : <span className="text-xs text-zinc-500">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 px-4 py-6 backdrop-blur-sm">
          <div className="my-auto w-full max-w-2xl rounded-3xl border border-zinc-700 bg-zinc-950 p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold text-white">{editingId ? "Edit Event" : "New Event"}</h3>
                <p className="text-xs text-zinc-400">Configure event details, price and UPI payment info.</p>
              </div>
              <button onClick={() => setShowForm(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800"><X size={20} /></button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><label className={label}>Event Title *</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="31st Night Party" className={field} /></div>
              <div><label className={label}>Slug (URL)</label><input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="31st-night-party" className={field} /></div>
              <div><label className={label}>Event Date</label><input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} className={field} /></div>
              <div><label className={label}>Event Time</label><input value={form.event_time} onChange={(e) => setForm({ ...form, event_time: e.target.value })} placeholder="8:00 PM" className={field} /></div>
              <div className="sm:col-span-2"><label className={label}>Venue</label><input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Wani's Club Level Up, Nashik" className={field} /></div>
              <div className="sm:col-span-2"><label className={label}>Description</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} /></div>
              <div><label className={label}>Ticket Price (₹) *</label><input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="numeric" className={field} /></div>
              <div><label className={label}>Capacity (0 = unlimited)</label><input value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} inputMode="numeric" className={field} /></div>
              <div><label className={label}>UPI ID *</label><input value={form.upi_id} onChange={(e) => setForm({ ...form, upi_id: e.target.value })} placeholder="name@bank" className={field} /></div>
              <div><label className={label}>UPI Payee Name *</label><input value={form.upi_payee_name} onChange={(e) => setForm({ ...form, upi_payee_name: e.target.value })} placeholder="Wani's Club Level Up" className={field} /></div>
              <div><label className={label}>UPI Note / Transaction Prefix</label><input value={form.upi_note} onChange={(e) => setForm({ ...form, upi_note: e.target.value })} placeholder="31st Night Party" className={field} /></div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-200"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Registration Open (Active)</label>
            </div>
            {error ? <p className="mt-3 text-sm text-red-400">{error}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowForm(false)} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300">Cancel</button>
              <button onClick={saveEvent} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">
                {saving ? <Loader2 size={16} className="animate-spin" /> : null} {saving ? "Saving..." : editingId ? "Save Changes" : "Create Event"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {qrEvent ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm" onClick={() => setQrEvent(null)}>
          <div className="w-full max-w-sm rounded-3xl border border-zinc-700 bg-zinc-950 p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white"><CalendarDays size={18} className="text-brand-orange" /> {qrEvent.title}</h3>
              <button onClick={() => setQrEvent(null)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800"><X size={20} /></button>
            </div>
            {(() => {
              const url = `${origin}/events/${qrEvent.slug}`;
              return (
                <>
                  <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/qr?text=${encodeURIComponent(url)}&size=340`} alt="Event QR" className="h-52 w-52" />
                  </div>
                  <p className="mt-3 break-all rounded-xl border border-zinc-800 bg-black/50 px-3 py-2 text-xs text-zinc-300">{url}</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button onClick={() => copyLink(url)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold text-black"><Copy size={13} /> {copied ? "Copied" : "Copy Link"}</button>
                    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200"><ExternalLink size={13} /> Open</a>
                    <a href={`/api/qr?text=${encodeURIComponent(url)}&size=520`} download={`event-qr-${qrEvent.slug}.png`} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200"><Download size={13} /> QR</a>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}
    </main>
  );
}
