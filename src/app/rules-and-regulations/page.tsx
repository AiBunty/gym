import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { callAppsScript } from "@/lib/appsScript";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Rules & Regulations | Wani's Club – Level Up",
  description: "Workout membership rules, nutrition subscription rules and gym etiquette for Wani's Club – Level Up, Nashik.",
};

const workoutRules = [
  "Membership fees must be paid in advance within the first five days of joining or renewal.",
  "Late payment charges are ₹200 from the 6th–10th day and ₹500 from the 11th day onwards.",
  "Training access may be suspended until outstanding fees are cleared.",
  "The 15-day membership is valid for 15 consecutive calendar days.",
  "Members attending 15 scattered days throughout a month must pay the full monthly membership fee.",
  "Membership fees are period-based and not attendance-based.",
  "Missed workouts due to personal commitments, holidays, travel or irregular attendance do not qualify for extensions or fee adjustments.",
  "Members must renew their membership on time.",
  "Memberships are personal and non-transferable.",
  "Fees are non-refundable for voluntary cancellations or absenteeism, subject to applicable law.",
  "Combo offers apply only to studio group training.",
  "Personal training is excluded from combo discounts.",
  "Management may revise fees with prior notice for new memberships and renewals.",
  "Scheduled studio holidays will be communicated in advance.",
  "Unexpected studio cancellations will be appropriately rescheduled or adjusted.",
];

const nutritionRules = [
  "All shake subscriptions must be paid in advance.",
  "Every new subscription requires a new Shake Subscription Card.",
  "Members must sign or confirm consumption after every shake.",
  "Single shakes are valid for the same day.",
  "25-shake packages are valid for 35 calendar days.",
  "30-shake packages are valid for 40 calendar days.",
  "Quarterly shake packages are valid for 3 months.",
  "Unused shakes expire after the subscription validity period unless an authorized extension has been approved.",
  "Shake subscriptions are personal and non-transferable.",
  "Unused shakes cannot be exchanged for cash or adjusted against workout fees.",
  "Additional shakes are charged separately.",
  "Members must disclose relevant food allergies and dietary restrictions.",
  "Nutrition guidance supports weight loss, weight gain and weight maintenance.",
  "Individual results may vary.",
  "Workout and nutrition subscriptions are tracked independently.",
];

const etiquette = [
  "Arrive 5–10 minutes before the scheduled workout.",
  "Attend the assigned workout batch.",
  "Obtain approval before changing batches.",
  "Wear appropriate workout attire and clean sports shoes where required.",
  "Maintain personal hygiene.",
  "Carry a personal towel and water bottle.",
  "Wipe equipment after use.",
  "Return equipment to its designated place.",
  "Handle equipment responsibly.",
  "Follow trainer instructions.",
  "Complete recommended warm-up and cool-down routines.",
  "Avoid unnecessary mobile phone usage.",
  "Do not photograph or record other members without consent.",
  "Respect fellow members, trainers and staff.",
  "Inform trainers about injuries, discomfort and relevant health conditions.",
  "Take responsibility for personal belongings.",
  "Obtain approval before bringing guests.",
  "Maintain studio cleanliness.",
  "Serious or repeated misconduct may result in suspension or termination, subject to applicable law.",
];

type PolicyResult = { ok?: boolean; policy?: { content_json?: string } };

async function loadPolicy(type: string, fallback: string[]): Promise<string[]> {
  try {
    const res = await callAppsScript({ action: "getPublishedPolicy", policyType: type });
    const data = res.data as PolicyResult;
    if (data?.ok && data.policy?.content_json) {
      const raw = data.policy.content_json;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
        if (typeof parsed === "string") return parsed.split("\n").map((s) => s.trim()).filter(Boolean);
      } catch {
        return raw.split("\n").map((s) => s.trim()).filter(Boolean);
      }
    }
  } catch {
    // ignore and use fallback
  }
  return fallback;
}

function RulesSection({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6">
      <h2 className="font-display text-2xl uppercase tracking-wide text-white">{title}</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">
        {items.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
    </section>
  );
}

export default async function RulesPage() {
  const [workout, nutrition, gymEtiquette] = await Promise.all([
    loadPolicy("workout", workoutRules),
    loadPolicy("nutrition", nutritionRules),
    loadPolicy("etiquette", etiquette),
  ]);

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_10%,rgba(255,125,0,0.22),transparent_35%),radial-gradient(circle_at_80%_18%,rgba(255,125,0,0.12),transparent_30%),radial-gradient(circle_at_50%_90%,rgba(148,163,184,0.1),transparent_40%)]" />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-orange">Policies</p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide sm:text-5xl">Rules &amp; Regulations</h1>
        <p className="mt-4 max-w-2xl text-zinc-400">
          Please read and follow these rules to keep our studio safe, respectful and effective for everyone.
        </p>

        <div className="mt-10 space-y-8">
          <RulesSection title="Workout Membership Rules" items={workout} />
          <RulesSection title="Nutrition Subscription Rules" items={nutrition} />
          <RulesSection title="Gym Etiquette" items={gymEtiquette} />
        </div>

        <p className="mt-12 text-center font-display text-sm uppercase tracking-[0.15em] text-brand-orange">
          Respect the space. Respect the people. Respect your fitness journey.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
