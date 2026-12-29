"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, QrCode, LogOut, CheckCircle2 } from "lucide-react";

type Connection = {
  configured?: boolean;
  instance?: string;
  state?: string;
  qr?: string;
  pairingCode?: string;
  message?: string;
  ok?: boolean;
};

export default function AdminWhatsAppPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<Connection | null>(null);
  const [qr, setQr] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const qrTimer = useRef<ReturnType<typeof setInterval> | null>(null);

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
        if (!d?.ok) router.push("/admin-login");
      })
      .catch(() => router.push("/admin-login"))
      .finally(() => setChecking(false));
  }, [router]);

  const post = useCallback(async (path: string, t: string) => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: t }),
    });
    return (await res.json()) as Connection;
  }, []);

  const refreshStatus = useCallback(
    async (t: string) => {
      try {
        const d = await post("/api/admin/whatsapp/status", t);
        setStatus(d);
        if (d.state === "open") {
          setQr("");
          setPairingCode("");
        }
      } catch {
        setError("Network error.");
      }
    },
    [post]
  );

  const startConnect = useCallback(
    async (t: string) => {
      setLoading(true);
      setError("");
      try {
        const d = await post("/api/admin/whatsapp/connect", t);
        setStatus(d);
        if (d.qr) setQr(d.qr);
        if (d.pairingCode) setPairingCode(d.pairingCode);
        if (d.message) setError(d.message);
      } catch {
        setError("Network error.");
      } finally {
        setLoading(false);
      }
    },
    [post]
  );

  useEffect(() => {
    if (!token || checking) return;
    refreshStatus(token);
    const poll = setInterval(() => refreshStatus(token), 4000);
    return () => clearInterval(poll);
  }, [token, checking, refreshStatus]);

  useEffect(() => {
    if (qrTimer.current) clearInterval(qrTimer.current);
    if (!token || !qr || status?.state === "open") return;
    qrTimer.current = setInterval(() => startConnect(token), 25000);
    return () => {
      if (qrTimer.current) clearInterval(qrTimer.current);
    };
  }, [token, qr, status?.state, startConnect]);

  const logout = async () => {
    setLoading(true);
    setError("");
    try {
      const d = await post("/api/admin/whatsapp/logout", token);
      if (d.ok === false) setError(d.message || "Failed to disconnect.");
      setQr("");
      setPairingCode("");
      await refreshStatus(token);
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="animate-spin" />
      </main>
    );
  }

  const connected = status?.state === "open";
  const configured = status?.configured !== false && status !== null;
  const qrSrc = qr ? (qr.startsWith("data:") ? qr : `data:image/png;base64,${qr}`) : "";

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">WhatsApp Connection</h1>
            <p className="text-sm text-zinc-400">Link your own WhatsApp number via WhatsApp Web QR to send automated messages.</p>
          </div>
          <div className="flex gap-2">
            <a href="/admin" className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800">Main Admin</a>
            <a href="/admin/whatsapp" className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 px-4 py-2 text-sm font-semibold hover:bg-zinc-700">
              <RefreshCw size={16} /> Refresh
            </a>
          </div>
        </header>

        {!configured ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
            <p className="font-bold">Evolution API is not configured.</p>
            <p className="mt-1">Set these environment variables (Vercel + local .env.local) to enable WhatsApp:</p>
            <ul className="mt-2 list-disc pl-5 text-amber-100">
              <li>EVOLUTION_API_URL (your Evolution API base URL)</li>
              <li>EVOLUTION_API_KEY (your Evolution API key)</li>
              <li>EVOLUTION_INSTANCE (e.g. levelup)</li>
            </ul>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-zinc-400">Instance</p>
                  <p className="text-lg font-bold">{status?.instance || "—"}</p>
                </div>
                <div className="flex items-center gap-2">
                  {connected ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1.5 text-sm font-semibold text-emerald-300">
                      <CheckCircle2 size={16} /> Connected
                    </span>
                  ) : (
                    <span className="rounded-full bg-zinc-800 px-3 py-1.5 text-sm font-semibold text-zinc-300">
                      State: {status?.state || "unknown"}
                    </span>
                  )}
                </div>
              </div>
              {error ? <p className="mt-3 text-sm text-red-400">{error}</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {!connected ? (
                  <button onClick={() => startConnect(token)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-60">
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />} {loading ? "Generating QR..." : qr ? "Refresh QR" : "Connect WhatsApp"}
                  </button>
                ) : (
                  <button onClick={logout} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-red-600/80 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-60">
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Disconnect
                  </button>
                )}
              </div>
            </div>

            {connected ? (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-sm text-emerald-200">
                Your WhatsApp number is connected. Form confirmations, reminders and invoices will be sent automatically.
              </div>
            ) : qrSrc ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-center">
                <h2 className="text-lg font-bold text-white">Scan the QR with WhatsApp</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  On your phone: WhatsApp → Settings → Linked Devices → Link a Device → scan this QR.
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrSrc} alt="WhatsApp QR code" className="mx-auto mt-4 h-64 w-64 rounded-xl bg-white p-3" />
                {pairingCode ? (
                  <p className="mt-3 text-sm text-zinc-300">
                    Or use pairing code: <span className="font-mono text-lg font-bold tracking-widest text-brand-orange">{pairingCode}</span>
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-zinc-500">This QR refreshes automatically. Keep this page open until the status shows Connected.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-400">
                Click <span className="font-semibold text-white">Connect WhatsApp</span> to generate a QR code and link your phone.
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
