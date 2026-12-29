import PlanPurchase from "@/components/PlanPurchase";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { getPackagesServer } from "@/lib/packagesServer";

export const revalidate = 300;

export const metadata = {
  title: "Protein Shake Packages & Nutrition | Wani's Club – Level Up",
  description: "Protein-rich nutrition shakes, nutrition guidance, weight loss, weight gain and weight maintenance support at Wani's Club – Level Up, Nashik.",
};

const benefits = [
  "Protein-rich nutrition shakes",
  "Nutrition guidance",
  "Weight loss guidance",
  "Weight gain guidance",
  "Weight maintenance guidance",
  "Balanced nutrition support",
];

const faqs = [
  { q: "Can I buy shakes without a workout membership?", a: "Yes. Shake subscriptions can be purchased independently, including for nutrition-only customers." },
  { q: "How long are shake packages valid?", a: "A single shake is valid for the same day, 25 shakes for 35 calendar days, and 30 shakes for 40 calendar days." },
  { q: "How is each shake redeemed?", a: "Visit the studio, confirm your shake, and our staff records it on your Shake Subscription Card." },
  { q: "Do unused shakes carry forward?", a: "Unused shakes expire after the validity period unless an authorized extension has been approved." },
];

export default async function NutritionPage() {
  const packages = await getPackagesServer();
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%),radial-gradient(circle_at_50%_90%,rgba(148,163,184,0.1),transparent_40%)]" />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Nutrition</p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">Protein Shake &amp; Nutrition Packages</h1>
        <p className="mt-4 max-w-2xl text-zinc-400">
          Protein-rich nutrition shakes with practical guidance to support your fitness goals. Shake subscriptions are
          personal, paid in advance, and tracked on your Shake Subscription Card.
        </p>

        <h2 className="mt-10 font-display text-2xl uppercase tracking-wide">Shake <span className="text-brand-orange">Pricing</span></h2>
        <div className="mt-4">
          <PlanPurchase types={["nutrition"]} purchaseType="nutrition" ctaLabel="Buy Subscription" variant="dark" initialPackages={packages} />
        </div>

        <section className="mt-12 grid gap-6 sm:grid-cols-2">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6">
            <h2 className="text-xl font-extrabold text-white">Nutrition Services</h2>
            <ul className="mt-3 space-y-2 text-sm text-zinc-300">
              {benefits.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-orange" /> {b}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6">
            <h2 className="text-xl font-extrabold text-white">How It Works</h2>
            <ol className="mt-3 space-y-2 text-sm text-zinc-300">
              <li><span className="font-semibold text-brand-orange">1.</span> Choose a shake package and start date.</li>
              <li><span className="font-semibold text-brand-orange">2.</span> Pay in advance and receive your unique Shake Subscription Card.</li>
              <li><span className="font-semibold text-brand-orange">3.</span> Each visit, confirm and record your shake with our staff.</li>
              <li><span className="font-semibold text-brand-orange">4.</span> Track consumed and remaining shakes on your card.</li>
            </ol>
          </div>
        </section>

        <section className="mt-12 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6">
          <h2 className="text-xl font-extrabold text-white">Nutrition Subscription Rules</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
            <li>All shake subscriptions must be paid in advance.</li>
            <li>Every new subscription requires a new Shake Subscription Card.</li>
            <li>Members must sign or confirm consumption after every shake.</li>
            <li>Single shakes are valid for the same day.</li>
            <li>25-shake packages are valid for 35 calendar days; 30-shake packages for 40 calendar days.</li>
            <li>Shake subscriptions are personal and non-transferable; unused shakes cannot be exchanged for cash.</li>
            <li>Individual results may vary. Workout and nutrition subscriptions are tracked independently.</li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="font-display text-2xl uppercase tracking-wide">Frequently Asked <span className="text-brand-orange">Questions</span></h2>
          <div className="mt-4 space-y-3">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
                <p className="font-bold text-white">{f.q}</p>
                <p className="mt-1 text-sm text-zinc-400">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
