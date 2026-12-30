"use client";

import AdminConsole from "@/components/admin/AdminConsole";

export default function AdminEmailPage() {
  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div>
          <h1 className="font-display text-3xl uppercase tracking-wide text-brand-orange">Email Settings</h1>
          <p className="text-sm text-zinc-300">Configure SMTP and email templates used for all notifications.</p>
        </div>
        <AdminConsole panel="email" />
      </div>
    </div>
  );
}
