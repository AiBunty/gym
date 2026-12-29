import PlanPurchase from "@/components/PlanPurchase";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { getPackagesServer } from "@/lib/packagesServer";

export const revalidate = 300;

export const metadata = {
  title: "Fitness + Nutrition Combo Plans | Wani's Club – Level Up",
  description: "Combine studio group workouts with protein shake subscriptions and unlock exclusive combo savings at Wani's Club – Level Up, Nashik.",
};

export default async function ComboPlansPage() {
  const packages = await getPackagesServer();
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%),radial-gradient(circle_at_50%_90%,rgba(148,163,184,0.1),transparent_40%)]" />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Fitness + Nutrition</p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">Combo Plans</h1>
        <p className="mt-4 max-w-2xl text-zinc-400">
          Combine professional studio group workouts with nutrition shakes and unlock exclusive membership savings.
          Combo offers apply only to studio group training.
        </p>

        <div className="mt-8">
          <PlanPurchase types={["combo"]} purchaseType="combo" highlightId="COMBO_Q90" ctaLabel="Select Combo" variant="dark" initialPackages={packages} />
        </div>

        <section className="mt-12 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6">
          <h2 className="text-xl font-extrabold text-white">Combo Benefits</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
            <li>Workout and nutrition subscriptions tracked independently.</li>
            <li>Combo discounts are applied to the workout component; shake value remains unchanged.</li>
            <li>One consolidated invoice with separate workout and nutrition line items.</li>
            <li>Personal training and online training are not included in combo packages.</li>
            <li>Quarterly and half-yearly packages are payable in full.</li>
            <li>Quarterly combos include the equivalent monthly shake quantity across the full 3-month validity.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
