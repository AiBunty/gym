import Link from "next/link";
import BackToTop from "@/components/BackToTop";
import LeadCapturePopup from "@/components/LeadCapturePopup";

export default function SiteFooter() {
  return (
    <>
    <BackToTop />
    <LeadCapturePopup />
    <footer className="mt-16 border-t border-white/10 bg-black/40">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 px-4 py-8 text-center sm:px-6 lg:px-8">
        <p className="font-display text-lg uppercase tracking-[0.18em] text-brand-orange">
          Train • Grow • Thrive
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-400">
          <Link href="/#fees" className="hover:text-brand-orange">Fees</Link>
          <Link href="/nutrition" className="hover:text-brand-orange">Nutrition</Link>
          <Link href="/combo-plans" className="hover:text-brand-orange">Combos</Link>
          <Link href="/rules-and-regulations" className="hover:text-brand-orange">Rules &amp; Regulations</Link>
          <Link href="/#location" className="hover:text-brand-orange">Location</Link>
        </div>
        <p className="text-xs text-zinc-500">
          © {new Date().getFullYear()} Wani&apos;s Club Level Up · Nashik
        </p>
      </div>
    </footer>
    </>
  );
}
