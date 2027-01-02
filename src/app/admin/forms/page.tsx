"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Copy, ExternalLink, Download, QrCode } from "lucide-react";

export default function AdminFormsPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(true);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState("");
  const [memberId, setMemberId] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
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

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  };

  const downloadPoster = async (type: string, openInNewTab = false) => {
    try {
      const res = await fetch("/api/admin/forms/poster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, type, baseUrl: origin, size: "A4" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d?.message || "Failed to generate poster.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (openInNewTab) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${type}-form-poster.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      alert("Failed to generate poster.");
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="animate-spin" />
      </main>
    );
  }

  const forms = [
    { key: "enquiry", title: "New Enquiry Form", path: "/enquiry", description: "Public lead/enquiry form. Also opens as the on-entry popup on the website." },
    { key: "admission", title: "New Admission Form", path: "/admission", description: "Public member admission form with photo upload (required), ID (optional), emergency contact and liability agreement." },
  ];

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Forms &amp; QR Codes</h1>
          <p className="text-sm text-zinc-400">Share these links or print the QR codes so customers can fill forms directly.</p>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          {forms.map((f) => {
            const url = `${origin}${f.path}`;
            const qrUrl = `/api/qr?text=${encodeURIComponent(url)}&size=360`;
            return (
              <div key={f.key} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <h2 className="text-xl font-bold text-white">{f.title}</h2>
                <p className="mt-1 text-sm text-zinc-400">{f.description}</p>
                <div className="mt-4 flex justify-center rounded-2xl border border-zinc-800 bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrUrl} alt={`${f.title} QR`} className="h-52 w-52" />
                </div>
                <div className="mt-4 rounded-xl border border-zinc-800 bg-black/50 px-3 py-2 text-xs break-all text-zinc-300">{url}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => copy(f.key, url)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold text-black">
                    <Copy size={14} /> {copied === f.key ? "Copied!" : "Copy Link"}
                  </button>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                    <ExternalLink size={14} /> Open Form
                  </a>
                  <a href={qrUrl} download={`${f.key}-qr.png`} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                    <Download size={14} /> Download QR
                  </a>
                  <button onClick={() => downloadPoster(f.key)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold text-black hover:brightness-110">
                    <Download size={14} /> Branded Poster PDF
                  </button>
                  <button onClick={() => downloadPoster(f.key, true)} className="inline-flex items-center gap-1.5 rounded-lg border border-brand-orange/60 px-3 py-2 text-xs font-semibold text-brand-orange">
                    Print Poster
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
          <h2 className="flex items-center gap-2 text-xl font-bold text-white"><QrCode size={20} className="text-brand-orange" /> Member QR Code</h2>
          <p className="mt-1 text-sm text-zinc-400">Generate the QR code for any member using their Member ID (e.g. LU-MEM-00001).</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input value={memberId} onChange={(e) => setMemberId(e.target.value.trim())} placeholder="LU-MEM-00001" className="rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-brand-orange" />
          </div>
          {memberId ? (
            <div className="mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <div className="rounded-2xl border border-zinc-800 bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr?text=${encodeURIComponent(memberId)}&size=280`} alt="Member QR" className="h-44 w-44" />
              </div>
              <div className="space-y-2">
                <p className="font-mono text-lg font-bold text-brand-orange">{memberId}</p>
                <a href={`/api/qr?text=${encodeURIComponent(memberId)}&size=420`} download={`member-qr-${memberId}.png`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold text-black">
                  <Download size={14} /> Download Member QR
                </a>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
