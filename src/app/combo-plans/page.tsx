import PlanPurchase from "@/components/PlanPurchase";

export const metadata = {
  title: "Fitness + Nutrition Combo Plans | Wani's Club – Level Up",
  description: "Combine studio group workouts with protein shake subscriptions and unlock exclusive combo savings at Wani's Club – Level Up, Nashik.",
};

export default function ComboPlansPage() {
  return (
    <main className="min-h-screen bg-white text-black">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#FF6500]">Fitness + Nutrition</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">Combo Plans</h1>
        <p className="mt-4 max-w-2xl text-zinc-600">
          Combine professional studio group workouts with nutrition shakes and unlock exclusive membership savings.
          Combo offers apply only to studio group training.
        </p>

        <div className="mt-8">
          <PlanPurchase types={["combo"]} purchaseType="combo" highlightId="COMBO_Q90" ctaLabel="Select Combo" />
        </div>

        <section className="mt-12 rounded-3xl border border-zinc-200 p-6">
          <h2 className="text-xl font-extrabold">Combo Benefits</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
            <li>Workout and nutrition subscriptions tracked independently.</li>
            <li>Combo discounts are applied to the workout component; shake value remains unchanged.</li>
            <li>One consolidated invoice with separate workout and nutrition line items.</li>
            <li>Personal training and online training are not included in combo packages.</li>
            <li>Quarterly and half-yearly packages are payable in full.</li>
            <li>Quarterly combos include the equivalent monthly shake quantity across the full 3-month validity.</li>
          </ul>
        </section>
      </section>
    </main>
  );
}
