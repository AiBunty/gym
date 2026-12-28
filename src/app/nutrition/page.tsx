import PlanPurchase from "@/components/PlanPurchase";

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
  { q: "How is each shake redeemed?", a: "Visit the studio, confirm your shake, and our staff records it on your digital Shake Subscription Card." },
  { q: "Do unused shakes carry forward?", a: "Unused shakes expire after the validity period unless an authorized extension has been approved." },
];

export default function NutritionPage() {
  return (
    <main className="min-h-screen bg-white text-black">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#FF6500]">Nutrition</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">Protein Shake &amp; Nutrition Packages</h1>
        <p className="mt-4 max-w-2xl text-zinc-600">
          Protein-rich nutrition shakes with practical guidance to support your fitness goals. Shake subscriptions are
          personal, paid in advance, and tracked on a digital Shake Subscription Card.
        </p>

        <h2 className="mt-10 text-2xl font-extrabold">Shake Pricing</h2>
        <div className="mt-4">
          <PlanPurchase types={["nutrition"]} purchaseType="nutrition" ctaLabel="Buy Subscription" />
        </div>

        <section className="mt-12 grid gap-6 sm:grid-cols-2">
          <div className="rounded-3xl border border-zinc-200 p-6">
            <h2 className="text-xl font-extrabold">Nutrition Services</h2>
            <ul className="mt-3 space-y-2 text-sm text-zinc-700">
              {benefits.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF6500]" /> {b}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-zinc-200 p-6">
            <h2 className="text-xl font-extrabold">How It Works</h2>
            <ol className="mt-3 space-y-2 text-sm text-zinc-700">
              <li><span className="font-semibold">1.</span> Choose a shake package and start date.</li>
              <li><span className="font-semibold">2.</span> Pay in advance and receive your unique Shake Subscription Card.</li>
              <li><span className="font-semibold">3.</span> Each visit, confirm and record your shake with our staff.</li>
              <li><span className="font-semibold">4.</span> Track consumed and remaining shakes on your digital card.</li>
            </ol>
          </div>
        </section>

        <section className="mt-12 rounded-3xl border border-zinc-200 p-6">
          <h2 className="text-xl font-extrabold">Nutrition Subscription Rules</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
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
          <h2 className="text-2xl font-extrabold">Frequently Asked Questions</h2>
          <div className="mt-4 space-y-3">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-2xl border border-zinc-200 p-4">
                <p className="font-bold">{f.q}</p>
                <p className="mt-1 text-sm text-zinc-600">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
