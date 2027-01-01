"use client";

import { useEffect, useState } from "react";
import { Smartphone, X, Copy } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function AdminInstallApp({ className }: { className?: string }) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    if (standalone) setInstalled(true);

    if ("serviceWorker" in navigator) {
      const w = window as unknown as { __levelupAdminSwRegistered?: boolean };
      if (!w.__levelupAdminSwRegistered) {
        w.__levelupAdminSwRegistered = true;
        navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" }).catch(() => {});
      }
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleClick = async () => {
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setPromptEvent(null);
      return;
    }
    setShowHelp(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${origin}/admin`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ||
          "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2 text-sm font-bold text-black hover:brightness-110"
        }
      >
        <Smartphone size={15} /> {installed ? "App Installed ✓" : "Install Admin App"}
      </button>

      {showHelp ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" onClick={() => setShowHelp(false)}>
          <div className="w-full max-w-md rounded-3xl border border-zinc-700 bg-zinc-950 p-6 text-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold">Install Admin App on your phone</h3>
                <p className="mt-1 text-xs text-zinc-300">Add an app icon to your home screen that opens the admin panel directly.</p>
              </div>
              <button onClick={() => setShowHelp(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800" aria-label="Close"><X size={20} /></button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="font-bold text-emerald-300">Android (Chrome)</p>
                <p className="mt-1 text-zinc-300">Open the admin page in Chrome → tap the <b>⋮</b> menu (top right) → tap <b>Install app</b> or <b>Add to Home screen</b> → Install.</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                <p className="font-bold text-sky-300">iPhone (Safari)</p>
                <p className="mt-1 text-zinc-300">Open the admin page in Safari → tap the <b>Share</b> button (square with arrow) → scroll down and tap <b>Add to Home Screen</b> → Add.</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-black/50 p-3">
                <p className="text-xs text-zinc-400">Admin page link</p>
                <p className="mt-1 break-all font-mono text-xs text-brand-orange">{origin}/admin</p>
                <button onClick={copyLink} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700">
                  <Copy size={13} /> {copied ? "Copied!" : "Copy Admin Link"}
                </button>
              </div>
              {installed ? <p className="text-center text-xs font-semibold text-emerald-300">App is already installed on this device.</p> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
