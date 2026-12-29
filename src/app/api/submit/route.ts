import { NextResponse } from "next/server";
import { loadCmsConfigFromRemote, sendSubmissionEmails } from "@/lib/email";
import { callAppsScript } from "@/lib/appsScript";
import { sendWhatsAppConfirmation } from "@/lib/notify";

type TrialOfferStatus = "eligible" | "already_redeemed";

type TrialOfferStore = {
  identities: Set<string>;
};

function getTrialOfferStore(): TrialOfferStore {
  const key = "__waniTrialOfferStore";
  const globalState = globalThis as typeof globalThis & {
    [key]?: TrialOfferStore;
  };

  if (!globalState[key]) {
    globalState[key] = { identities: new Set<string>() };
  }

  return globalState[key]!;
}

function normalizePhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

function getIdentityKeys(phone: string, email: string): string[] {
  const keys: string[] = [];
  const normalizedPhone = normalizePhone(phone);
  const normalizedEmail = normalizeEmail(email);

  if (normalizedPhone) keys.push(`phone:${normalizedPhone}`);
  if (normalizedEmail) keys.push(`email:${normalizedEmail}`);
  return keys;
}

function resolveTrialOfferStatus(phone: string, email: string): TrialOfferStatus {
  const store = getTrialOfferStore();
  const keys = getIdentityKeys(phone, email);
  return keys.some((key) => store.identities.has(key))
    ? "already_redeemed"
    : "eligible";
}

function markTrialOfferRedeemed(phone: string, email: string) {
  const store = getTrialOfferStore();
  const keys = getIdentityKeys(phone, email);
  for (const key of keys) {
    store.identities.add(key);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const data = payload && typeof payload.data === "object" ? payload.data : {};
    const name = String((data as Record<string, unknown>).name || "").trim();
    const phone = String((data as Record<string, unknown>).phone || "").trim();
    const email = String((data as Record<string, unknown>).email || "").trim();

    if (!name || !phone || !email) {
      return NextResponse.json(
        {
          ok: false,
          message: "Name, mobile number, and email are required.",
        },
        { status: 400 }
      );
    }

    const formType = String(payload?.formType || "").toLowerCase();
    const isTrialSubmission = formType === "trial";
    const trialOfferStatus: TrialOfferStatus = isTrialSubmission
      ? resolveTrialOfferStatus(phone, email)
      : "eligible";
    if (formType === "weight_loss_program") {
      const startDate = String((data as Record<string, unknown>).startDate || "").trim();
      const planName = String((data as Record<string, unknown>).planName || "").trim().toLowerCase();

      if (startDate && planName.includes("lap")) {
        const cms = await loadCmsConfigFromRemote();
        const matchedPlan = (cms.lapPlans || []).find((plan) =>
          plan.title.trim().toLowerCase() === planName
        );

        const cutoffHours = Number(matchedPlan?.registrationCutoffHours ?? 6);
        const startAt = new Date(`${startDate}T00:00:00`);
        const cutoffAt = new Date(startAt.getTime() - cutoffHours * 60 * 60 * 1000);

        if (!Number.isNaN(cutoffAt.getTime()) && Date.now() >= cutoffAt.getTime()) {
          return NextResponse.json(
            {
              ok: false,
              message: `Registration is closed for this LAP session. It closes ${cutoffHours} hours before start date.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const mergedData = {
      ...(data as Record<string, unknown>),
      ...(isTrialSubmission ? { offerStatus: trialOfferStatus } : {}),
    };

    const requestBody = JSON.stringify({
      ...payload,
      data: mergedData,
      source: "wani-club-level-up-site",
      submittedAt: new Date().toISOString(),
    });

    const submissionPayload = JSON.parse(requestBody) as Record<string, unknown>;
    const result = await callAppsScript({ action: "saveSubmission", ...submissionPayload });
    if (!result.ok || !(result.data as { ok?: boolean })?.ok) {
      return NextResponse.json(
        { ok: false, message: String(result.data?.message || "Failed to submit form data.") },
        { status: 502 }
      );
    }

    if (isTrialSubmission) {
      markTrialOfferRedeemed(phone, email);
    }

    let whatsapp = { ok: false, message: "skipped" };
    try {
      whatsapp = await sendWhatsAppConfirmation({
        formType: String(payload.formType || ""),
        name,
        phone,
        planName: String((mergedData as Record<string, unknown>).planName || ""),
        planPrice: String((mergedData as Record<string, unknown>).planPrice || ""),
        batch: String((mergedData as Record<string, unknown>).batch || ""),
        note: String((mergedData as Record<string, unknown>).preferredSlot || ""),
      });
    } catch (waError) {
      console.error("Submission WhatsApp error:", waError);
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Submission saved.",
        offerStatus: isTrialSubmission ? trialOfferStatus : undefined,
        whatsapp,
        email: await (async () => {
          try {
            return await sendSubmissionEmails({
              formType: String(payload.formType || ""),
              submittedAt: new Date().toISOString(),
              name,
              email,
              phone,
              program: String((mergedData as Record<string, unknown>).program || ""),
              planName: String((mergedData as Record<string, unknown>).planName || ""),
              planPrice: String((mergedData as Record<string, unknown>).planPrice || ""),
              goal: String((mergedData as Record<string, unknown>).goal || ""),
              batch: String((mergedData as Record<string, unknown>).batch || ""),
              age: String((mergedData as Record<string, unknown>).age || ""),
              gender: String((mergedData as Record<string, unknown>).gender || ""),
              strengthLevel: String((mergedData as Record<string, unknown>).strengthLevel || ""),
              preferredSlot: String((mergedData as Record<string, unknown>).preferredSlot || ""),
              notes: String((mergedData as Record<string, unknown>).notes || ""),
              currentWeight: String((mergedData as Record<string, unknown>).currentWeight || ""),
              targetWeight: String((mergedData as Record<string, unknown>).targetWeight || ""),
              startDate: String((mergedData as Record<string, unknown>).startDate || ""),
              endDate: String((mergedData as Record<string, unknown>).endDate || ""),
            });
          } catch (mailError) {
            return {
              ok: false,
              skipped: false,
              error: mailError instanceof Error ? mailError.message : "Email failed",
            };
          }
        })(),
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Failed to submit form data.",
      },
      { status: 500 }
    );
  }
}
