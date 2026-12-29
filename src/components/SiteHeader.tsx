"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const links = [
  { label: "Home", href: "/#home" },
  { label: "Fees", href: "/#fees" },
  { label: "Nutrition", href: "/nutrition" },
  { label: "Combos", href: "/combo-plans" },
  { label: "PT", href: "/#pt" },
  { label: "LAP", href: "/#lap" },
  { label: "Rules", href: "/rules-and-regulations" },
  { label: "Enquiry", href: "/enquiry" },
  { label: "Location", href: "/#location" },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-black/70 backdrop-blur-lg">
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/#home" className="flex items-center gap-3">
          <Image
            src="https://i.ibb.co/QBfngyt/Untitled-design-7.png"
            alt="Wani's Club Level Up logo"
            width={42}
            height={42}
            className="rounded-full bg-white object-contain p-1"
            priority
          />
          <span className="font-display text-sm uppercase tracking-[0.16em] text-white sm:text-base">
            Wani&apos;s Club Level Up
          </span>
        </Link>

        <div className="hidden items-center gap-4 lg:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-300 transition hover:text-brand-orange"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900/70 text-white transition hover:border-brand-orange lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <Link
            href="/#trial-form"
            className="rounded-full bg-brand-orange px-4 py-2 text-xs font-semibold text-black transition hover:brightness-110 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            Claim Guest Pass
          </Link>
        </div>
      </nav>

      {open ? (
        <div className="border-t border-white/10 bg-black/90 px-4 py-3 backdrop-blur-lg lg:hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-2">
            {links.map((link) => (
              <Link
                key={`m-${link.href}`}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-full border border-zinc-700 bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-zinc-200 transition hover:border-brand-orange hover:text-brand-orange"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </header>
  );
}
