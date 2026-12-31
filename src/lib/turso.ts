import { createClient, type Client, type InValue } from "@libsql/client";
import crypto from "node:crypto";

type Payload = Record<string, unknown>;
type ActionResult = { ok: boolean; status: number; data: Record<string, unknown> };

let cachedClient: Client | null = null;

export function isTursoConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

function db(): Client {
  if (!cachedClient) {
    cachedClient = createClient({
      url: String(process.env.TURSO_DATABASE_URL),
      authToken: String(process.env.TURSO_AUTH_TOKEN),
    });
  }
  return cachedClient;
}

function q(ident: string): string {
  return '"' + String(ident).replace(/"/g, '""') + '"';
}

function toObjects(result: { columns: string[]; rows: unknown[] }): Record<string, unknown>[] {
  const cols = result.columns || [];
  return (result.rows || []).map((row) => {
    const obj: Record<string, unknown> = {};
    for (const col of cols) {
      obj[col] = (row as Record<string, unknown>)[col];
    }
    return obj;
  });
}

async function rows(sql: string, args: InValue[] = []): Promise<Record<string, unknown>[]> {
  const res = await db().execute({ sql, args });
  return toObjects(res as unknown as { columns: string[]; rows: unknown[] });
}

async function run(sql: string, args: InValue[] = []) {
  return db().execute({ sql, args });
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const normEmail = (v: unknown) => str(v).trim().toLowerCase();
const normMobile = (v: unknown) => str(v).replace(/[^\d]/g, "");

/* ---------- IST date helpers ---------- */
function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
function nowIst(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")} ${hour}:${get("minute")}:${get("second")}`;
}
function parseYmd(s: unknown): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(s).trim());
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(str(s));
  const ms = d.getTime();
  return Number.isNaN(ms) ? Date.now() : ms;
}
function fmtYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
function addDaysYmd(ymd: unknown, days: number): string {
  return fmtYmd(parseYmd(ymd) + days * 86400000);
}
function addMonthsClampedYmd(ymd: unknown, months: number): string {
  const d = new Date(parseYmd(ymd));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const day = d.getUTCDate();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmtYmd(Date.UTC(y, m, Math.min(day, lastDay)));
}
function daysLeft(ymd: unknown): number {
  return Math.floor((parseYmd(ymd) - parseYmd(todayIst())) / 86400000);
}
function computeSubscriptionExpiry(startYmd: string, months: number, days: number): string {
  if (days > 0) return addDaysYmd(startYmd, days - 1);
  return addDaysYmd(addMonthsClampedYmd(startYmd, months || 1), -1);
}
function deriveStatus(expiryYmd: string): string {
  if (str(expiryYmd) < todayIst()) return "EXPIRED";
  return daysLeft(expiryYmd) <= 7 ? "EXPIRING_SOON" : "ACTIVE";
}

async function nextId(table: string, column: string, prefix: string, pad: number): Promise<string> {
  const list = await rows(`SELECT ${q(column)} AS v FROM ${q(table)}`);
  let max = 0;
  for (const r of list) {
    const m = /(\d+)$/.exec(str(r.v));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return prefix + String(max + 1).padStart(pad, "0");
}

async function appendAudit(
  actorId: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  previousValue: string,
  newValue: string,
  reason: string
) {
  try {
    const auditId = await nextId("audit_logs", "audit_id", "AUD-", 7);
    await run(
      `INSERT INTO audit_logs (audit_id, actor_id, actor_role, action, entity_type, entity_id, previous_value, new_value, reason, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [auditId, actorId, actorRole, action, entityType, entityId, previousValue, newValue, reason, nowIst()]
    );
  } catch {
    // audit failures should not block operations
  }
}

/* ================= PACKAGES ================= */
async function getPackages() {
  const packages = await rows("SELECT * FROM packages ORDER BY display_order");
  return { ok: true, packages };
}

async function savePackage(pkg: Payload) {
  const packageId = str(pkg.package_id).trim();
  if (!packageId) return { ok: false, message: "package_id is required." };
  if (!str(pkg.package_name).trim()) return { ok: false, message: "package_name is required." };
  const regular = num(pkg.regular_price);
  const finalPrice = num(pkg.final_price);
  if (regular < 0 || finalPrice < 0) return { ok: false, message: "Prices cannot be negative." };
  if (finalPrice > regular) return { ok: false, message: "final_price cannot exceed regular_price." };
  if (str(pkg.package_type) === "combo") {
    const wa = num(pkg.workout_amount);
    const na = num(pkg.nutrition_amount);
    if (Math.abs(wa + na - finalPrice) > 0.01) {
      return { ok: false, message: "Combo validation failed: workout_amount + nutrition_amount must equal final_price." };
    }
  }

  const row = [
    packageId,
    str(pkg.package_name),
    str(pkg.package_type || "studio_group"),
    num(pkg.duration_value),
    str(pkg.duration_unit || "day"),
    num(pkg.total_shakes),
    num(pkg.shake_validity),
    pkg.validity_days !== undefined ? num(pkg.validity_days) : num(pkg.validityDays),
    regular,
    finalPrice,
    num(pkg.workout_amount),
    num(pkg.nutrition_amount),
    num(pkg.discount),
    str(pkg.effective_from || todayIst()),
    str(pkg.active) === "false" || pkg.active === false ? "false" : "true",
    num(pkg.display_order),
    pkg.featured === true || str(pkg.featured) === "true" ? "true" : "false",
  ];
  await run(
    `INSERT INTO packages (package_id, package_name, package_type, duration_value, duration_unit, total_shakes, shake_validity, validity_days, regular_price, final_price, workout_amount, nutrition_amount, discount, effective_from, active, display_order, featured)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(package_id) DO UPDATE SET
       package_name=excluded.package_name, package_type=excluded.package_type, duration_value=excluded.duration_value,
       duration_unit=excluded.duration_unit, total_shakes=excluded.total_shakes, shake_validity=excluded.shake_validity,
       validity_days=excluded.validity_days,
       regular_price=excluded.regular_price, final_price=excluded.final_price, workout_amount=excluded.workout_amount,
       nutrition_amount=excluded.nutrition_amount, discount=excluded.discount, effective_from=excluded.effective_from,
       active=excluded.active, display_order=excluded.display_order, featured=excluded.featured`,
    row as InValue[]
  );
  await appendAudit("admin", "admin", "SAVE_PACKAGE", "Package", packageId, "", "updated", "");
  return { ok: true, message: "Package saved. Existing purchases keep their pricing snapshot." };
}

async function getPackageById(packageId: string): Promise<Record<string, unknown> | null> {
  const list = await rows("SELECT * FROM packages WHERE package_id = ? LIMIT 1", [packageId]);
  return list[0] || null;
}

/* ================= CRM LEADS ================= */
const LEAD_STAGES = ["ENQUIRY", "REGISTERED", "INTERESTED", "CONFUSED", "NOT_INTERESTED"];

async function createLead(payload: Payload) {
  const name = str(payload.fullName ?? payload.name).trim();
  const mobile = normMobile(payload.mobile ?? payload.phone);
  const email = normEmail(payload.email);
  const goal = str(payload.goal ?? payload.fitnessGoal ?? "Not specified").trim();
  const message = str(payload.message ?? payload.notes).trim();
  const source = str(payload.source ?? "Website Enquiry").trim();
  if (!name) return { ok: false, message: "Name is required." };
  if (!mobile && !email) return { ok: false, message: "Mobile number or email is required." };

  const existing = await rows(
    `SELECT lead_id FROM crm_leads WHERE (mobile = ? AND mobile != '') OR (email = ? AND email != '') LIMIT 1`,
    [mobile, email]
  );
  if (existing.length > 0) {
    const leadId = str(existing[0].lead_id);
    await run("UPDATE crm_leads SET goal = ?, message = CASE WHEN ? != '' THEN ? ELSE message END, updated_at = ? WHERE lead_id = ?", [
      goal,
      message,
      message,
      nowIst(),
      leadId,
    ]);
    return { ok: true, leadId, duplicate: true, message: "Lead already exists." };
  }
  const leadId = await nextId("crm_leads", "lead_id", "LU-LEAD-", 5);
  const now = nowIst();
  await run(
    `INSERT INTO crm_leads (lead_id, full_name, mobile, email, goal, message, source, stage, assigned_to, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [leadId, name, mobile, email, goal, message, source, "ENQUIRY", "", now, now]
  );
  return { ok: true, leadId, duplicate: false };
}

async function listLeads() {
  const leads = await rows("SELECT * FROM crm_leads");
  const notes = await rows("SELECT lead_id, follow_up_date FROM crm_notes");
  const noteCounts: Record<string, number> = {};
  const followUps: Record<string, string> = {};
  for (const n of notes) {
    const lid = str(n.lead_id);
    noteCounts[lid] = (noteCounts[lid] || 0) + 1;
    const fu = str(n.follow_up_date);
    if (fu && (!followUps[lid] || fu > followUps[lid])) followUps[lid] = fu;
  }
  const result = leads.map((l) => ({
    ...l,
    note_count: noteCounts[str(l.lead_id)] || 0,
    next_follow_up: followUps[str(l.lead_id)] || "",
  }));
  return { ok: true, leads: result };
}

async function updateLeadStage(leadId: string, stage: string, assignedTo?: string) {
  if (!leadId) return { ok: false, message: "Lead ID is required." };
  const st = str(stage).toUpperCase();
  if (LEAD_STAGES.indexOf(st) === -1) return { ok: false, message: "Invalid stage." };
  const existing = await rows("SELECT stage FROM crm_leads WHERE lead_id = ? LIMIT 1", [leadId]);
  if (!existing.length) return { ok: false, message: "Lead not found." };
  const previous = str(existing[0].stage);
  await run("UPDATE crm_leads SET stage = ?, updated_at = ? WHERE lead_id = ?", [st, nowIst(), leadId]);
  if (assignedTo !== undefined) await run("UPDATE crm_leads SET assigned_to = ? WHERE lead_id = ?", [str(assignedTo), leadId]);
  await appendAudit(str(assignedTo || "admin"), "admin", "UPDATE_LEAD_STAGE", "Lead", leadId, previous, st, "");
  return { ok: true, message: "Stage updated to " + st + "." };
}

async function addLeadNote(payload: Payload) {
  const leadId = str(payload.leadId).trim();
  const content = str(payload.content).trim();
  if (!leadId || !content) return { ok: false, message: "Lead and note content are required." };
  const noteType = str(payload.noteType || "NOTE").toUpperCase() === "FOLLOWUP" ? "FOLLOWUP" : "NOTE";
  const noteId = await nextId("crm_notes", "note_id", "LU-NOTE-", 6);
  await run(
    "INSERT INTO crm_notes (note_id, lead_id, note_type, content, follow_up_date, created_by, created_at) VALUES (?,?,?,?,?,?,?)",
    [noteId, leadId, noteType, content, str(payload.followUpDate), str(payload.createdBy || "admin"), nowIst()]
  );
  await run("UPDATE crm_leads SET updated_at = ? WHERE lead_id = ?", [nowIst(), leadId]);
  return { ok: true, noteId, message: "Saved." };
}

async function listLeadNotes(leadId: string) {
  const notes = await rows("SELECT * FROM crm_notes WHERE lead_id = ? ORDER BY created_at DESC", [str(leadId)]);
  return { ok: true, notes };
}

/* ================= MEMBERS / ADMISSIONS / SUBSCRIPTIONS ================= */
const PIPELINE_STAGES = ["ACTIVE", "ON_BREAK", "DISCONTINUED"];

function normalizePipelineStage(v: unknown): string {
  const s = str(v).trim().toUpperCase().replace(/\s+/g, "_");
  if (s === "ON_BREAK" || s === "BREAK" || s === "PAUSED") return "ON_BREAK";
  if (s === "DISCONTINUED" || s === "INACTIVE" || s === "LEFT") return "DISCONTINUED";
  return "ACTIVE";
}

async function upsertMember(payload: Payload): Promise<{ memberId: string; created: boolean }> {
  const fullName = str(payload.fullName ?? payload.name).trim();
  const email = normEmail(payload.email);
  const mobile = normMobile(payload.mobile ?? payload.phone);
  const goal = str(payload.fitnessGoal ?? payload.goal ?? "General Fitness").trim();
  const batch = str(payload.batch).trim();
  const now = nowIst();
  const today = todayIst();
  if (!fullName) throw new Error("Member name is required.");
  if (!email && !mobile) throw new Error("Member email or mobile is required.");

  const existing = await rows(
    "SELECT member_id FROM members WHERE (email = ? AND email != '') OR (mobile = ? AND mobile != '') LIMIT 1",
    [email, mobile]
  );
  if (existing.length > 0) {
    const memberId = str(existing[0].member_id);
    await run("UPDATE members SET full_name = ?, fitness_goal = ?, batch = CASE WHEN ? != '' THEN ? ELSE batch END, updated_at = ? WHERE member_id = ?", [
      fullName || null,
      goal,
      batch,
      batch,
      now,
      memberId,
    ]);
    return { memberId, created: false };
  }
  const memberId = await nextId("members", "member_id", "LU-MEM-", 5);
  await run(
    `INSERT INTO members (member_id, full_name, mobile, email, joining_date, fitness_goal, member_status, digital_portal_enabled, email_verified, email_notifications_enabled, batch, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [memberId, fullName, mobile, email, today, goal, "ACTIVE", "false", "false", "true", batch, now, now]
  );
  return { memberId, created: true };
}

function computeExpiryForPlan(startYmd: string, durationMonths: number, durationDays: number, validityDays?: number): string {
  const v = num(validityDays);
  if (v > 0) return addDaysYmd(startYmd, v - 1);
  if (num(durationDays) > 0) return addDaysYmd(startYmd, num(durationDays) - 1);
  return addDaysYmd(addMonthsClampedYmd(startYmd, num(durationMonths) || 1), -1);
}

function deriveSubscriptionStatusFrom(sub: Record<string, unknown>): string {
  const current = str(sub.status).toUpperCase();
  const payment = str(sub.payment_status).toUpperCase();
  if (current === "CANCELLED" || payment === "CANCELLED") return "CANCELLED";
  if (payment !== "PAID") return "PENDING_PAYMENT";
  const start = str(sub.start_date);
  if (start && start > todayIst()) return "SCHEDULED";
  return deriveStatus(str(sub.expiry_date));
}

function pickPrimarySubscription(subs: Record<string, unknown>[]): Record<string, unknown> | null {
  const live = subs.filter((s) => str(s.status).toUpperCase() !== "CANCELLED" && str(s.payment_status).toUpperCase() !== "CANCELLED");
  if (!live.length) return null;
  const paid = live.filter((s) => str(s.payment_status).toUpperCase() === "PAID");
  const pool = paid.length ? paid : live;
  return pool.reduce((best, cur) => (str(cur.expiry_date) > str(best.expiry_date) ? cur : best), pool[0]);
}

async function insertPaymentRow(args: {
  memberId: string;
  subscriptionId: string;
  invoiceId: string;
  amountDue: number;
  amountPaid: number;
  paymentStatus: string;
  paymentMethod: string;
  paymentReference: string;
  paymentDate?: string;
  recordedBy: string;
}) {
  const paymentId = await nextId("payments", "payment_id", "LU-PAY-", 7);
  const statusLabel = args.paymentStatus.toUpperCase() === "PAID" ? "Paid" : "Partially Paid";
  await run(
    "INSERT INTO payments (payment_id, member_id, invoice_id, purchase_type, purchase_reference, amount_due, amount_paid, payment_method, payment_reference, payment_date, payment_status, recorded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [
      paymentId,
      args.memberId,
      args.invoiceId || "",
      "Subscription",
      args.subscriptionId,
      num(args.amountDue),
      num(args.amountPaid),
      args.paymentMethod || "Cash",
      args.paymentReference || "",
      args.paymentDate || todayIst(),
      statusLabel,
      args.recordedBy || "admin",
      nowIst(),
    ]
  );
  return paymentId;
}

async function updateInvoicePaid(invoiceId: string, fee: number, paid: number) {
  if (!invoiceId) return;
  const outstanding = Math.max(0, num(fee) - num(paid));
  const status = outstanding <= 0 ? "Paid" : num(paid) > 0 ? "Partially Paid" : "Pending";
  await run("UPDATE invoices SET paid_amount = ?, outstanding_amount = ?, invoice_status = ? WHERE invoice_id = ?", [num(paid), outstanding, status, invoiceId]);
}

async function createSubscriptionCore(payload: Payload) {
  await ensureSchema();
  const memberId = str(payload.memberId).trim();
  if (!memberId) return { ok: false, message: "Member is required." };
  let planName = str(payload.planName).trim();
  let durationMonths = num(payload.durationMonths);
  let durationDays = num(payload.durationDays);
  let validityDays = num(payload.validityDays);
  let feeAmount = payload.feeAmount !== undefined && payload.feeAmount !== "" ? num(payload.feeAmount) : 0;
  let packageId = str(payload.packageId || "").trim();

  if (packageId) {
    const pkg = await getPackageById(packageId);
    if (pkg) {
      if (!planName) planName = str(pkg.package_name);
      if (!feeAmount) feeAmount = num(pkg.final_price);
      if (!durationMonths && !durationDays && !validityDays) {
        if (str(pkg.duration_unit) === "month") durationMonths = num(pkg.duration_value) || 1;
        else durationDays = num(pkg.duration_value) || 30;
      }
      if (!validityDays) validityDays = num(pkg.validity_days);
    }
  }
  if (!planName) return { ok: false, message: "Plan name is required." };
  if (!durationMonths && !durationDays && !validityDays) return { ok: false, message: "Plan duration is required." };
  if (feeAmount <= 0) return { ok: false, message: "Fee amount is required." };

  const startDate = str(payload.startDate || todayIst());
  const expiryDate = computeExpiryForPlan(startDate, durationMonths, durationDays, validityDays);
  const amountPaid = payload.amountPaid !== undefined && payload.amountPaid !== "" ? num(payload.amountPaid) : 0;
  const paymentStatus = amountPaid >= feeAmount ? "PAID" : amountPaid > 0 ? "PARTIAL" : "PENDING";
  const provisional = { status: "ACTIVE", payment_status: paymentStatus, start_date: startDate, expiry_date: expiryDate };
  const status = deriveSubscriptionStatusFrom(provisional);
  const id = await nextId("member_subscriptions", "subscription_id", "LU-SUB-", 5);
  const now = nowIst();

  const invoice = await createInvoiceWithItems(
    memberId,
    [{ description: `${planName} (${startDate} to ${expiryDate})`, category: "Membership", quantity: 1, unitPrice: feeAmount, discount: 0, netAmount: feeAmount }],
    0,
    feeAmount
  );
  await updateInvoicePaid(invoice.invoiceId, feeAmount, amountPaid);
  if (amountPaid > 0) {
    await insertPaymentRow({
      memberId,
      subscriptionId: id,
      invoiceId: invoice.invoiceId,
      amountDue: feeAmount,
      amountPaid,
      paymentStatus,
      paymentMethod: str(payload.paymentMethod || "Cash"),
      paymentReference: str(payload.paymentReference || ""),
      recordedBy: str(payload.recordedBy || "admin"),
    });
  }

  await run(
    `INSERT INTO member_subscriptions (subscription_id, member_id, package_id, plan_name, duration_months, duration_days, start_date, expiry_date, fee_amount, amount_paid, payment_status, status, payment_method, notes, auto_renew, renewed_from, renewal_kind, due_date, renewal_notified_at, renewal_reminder_last_sent_date, cancelled_reason, invoice_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      memberId,
      packageId,
      planName,
      durationMonths,
      durationDays,
      startDate,
      expiryDate,
      feeAmount,
      amountPaid,
      paymentStatus,
      status,
      str(payload.paymentMethod || "Cash"),
      str(payload.notes || ""),
      payload.autoRenew === false ? "false" : "true",
      str(payload.renewedFrom || ""),
      str(payload.renewalKind || "MANUAL").toUpperCase() === "AUTO" ? "AUTO" : "MANUAL",
      str(payload.dueDate || ""),
      str(payload.renewalNotifiedAt || ""),
      str(payload.renewalReminderLastSentDate || ""),
      str(payload.cancelledReason || ""),
      invoice.invoiceId,
      now,
      now,
    ]
  );
  return {
    ok: true,
    subscriptionId: id,
    memberId,
    planName,
    startDate,
    expiryDate,
    feeAmount,
    amountPaid,
    outstanding: Math.max(0, feeAmount - amountPaid),
    status,
    paymentStatus,
    invoiceId: invoice.invoiceId,
    invoiceNumber: invoice.invoiceNumber,
  };
}

async function refreshSubscriptionStatuses() {
  const subs = await rows("SELECT * FROM member_subscriptions");
  for (const s of subs) {
    const current = str(s.status).toUpperCase();
    const derived = deriveSubscriptionStatusFrom(s);
    if (current !== derived) {
      await run("UPDATE member_subscriptions SET status = ?, updated_at = ? WHERE subscription_id = ?", [
        derived,
        nowIst(),
        str(s.subscription_id),
      ]);
    }
  }
}

async function createAdmission(payload: Payload) {
  const fullName = str(payload.fullName ?? payload.name).trim();
  const mobile = normMobile(payload.mobile ?? payload.phone);
  const email = normEmail(payload.email);
  const batch = str(payload.batch).trim();
  if (!fullName) return { ok: false, message: "Full name is required." };
  if (!mobile) return { ok: false, message: "Mobile number is required." };
  const accepted = payload.liabilityAccepted === true || str(payload.liabilityAccepted) === "true";
  if (!accepted) return { ok: false, message: "Liability waiver must be accepted." };
  const emName = str(payload.emergencyContactName).trim();
  const emPhone = normMobile(payload.emergencyContactPhone);
  if (!emName || !emPhone) return { ok: false, message: "Emergency contact name and phone are required." };

  const member = await upsertMember(payload);
  const joiningDate = str(payload.joiningDate || todayIst());
  const now = nowIst();
  await run("UPDATE members SET joining_date = ?, member_status = ?, batch = CASE WHEN ? != '' THEN ? ELSE batch END, updated_at = ? WHERE member_id = ?", [
    joiningDate,
    "ACTIVE",
    batch,
    batch,
    now,
    member.memberId,
  ]);

  const admissionId = await nextId("admissions", "admission_id", "LU-ADM-", 5);
  await run(
    `INSERT INTO admissions (admission_id, member_id, full_name, mobile, email, dob, gender, address, fitness_goal, joining_date, emergency_contact_name, emergency_contact_phone, emergency_contact_relation, health_info, liability_accepted, liability_accepted_at, admission_date, batch, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      admissionId,
      member.memberId,
      fullName,
      mobile,
      email,
      str(payload.dob),
      str(payload.gender),
      str(payload.address),
      str(payload.fitnessGoal ?? payload.goal),
      joiningDate,
      emName,
      emPhone,
      str(payload.emergencyContactRelation),
      str(payload.healthInfo),
      "true",
      now,
      str(payload.admissionDate || todayIst()),
      batch,
      now,
    ]
  );

  let subscription: Record<string, unknown> | null = null;
  const plan = (payload.plan ?? null) as Payload | null;
  if (plan && (plan.planName || plan.packageId || plan.durationMonths || plan.durationDays)) {
    const subRes = await createSubscriptionCore({
      ...plan,
      memberId: member.memberId,
      startDate: plan.startDate || joiningDate,
    });
    if (subRes.ok) subscription = subRes;
  }

  return { ok: true, admissionId, memberId: member.memberId, subscription };
}

async function listAdmissions() {
  const admissions = await rows("SELECT * FROM admissions ORDER BY created_at DESC");
  return { ok: true, admissions };
}

async function updateMemberPipeline(memberId: string, stage: string) {
  if (!memberId) return { ok: false, message: "Member ID is required." };
  const st = normalizePipelineStage(stage);
  if (PIPELINE_STAGES.indexOf(st) === -1) return { ok: false, message: "Invalid stage." };
  const existing = await rows("SELECT member_status FROM members WHERE member_id = ? LIMIT 1", [memberId]);
  if (!existing.length) return { ok: false, message: "Member not found." };
  await run("UPDATE members SET member_status = ?, updated_at = ? WHERE member_id = ?", [st, nowIst(), memberId]);
  if (st !== "ACTIVE") {
    const allSubs = await rows("SELECT * FROM member_subscriptions");
    for (const s of allSubs) {
      if (str(s.member_id) !== memberId) continue;
      const kind = str(s.renewal_kind).toUpperCase();
      const paid = str(s.payment_status).toUpperCase() === "PAID";
      const cancelled = str(s.status).toUpperCase() === "CANCELLED" || str(s.payment_status).toUpperCase() === "CANCELLED";
      if (kind === "AUTO" && !paid && !cancelled) {
        await run("UPDATE member_subscriptions SET status = 'CANCELLED', payment_status = 'CANCELLED', cancelled_reason = ?, auto_renew = 'false', updated_at = ? WHERE subscription_id = ?", [
          `Member moved to ${st}`,
          nowIst(),
          str(s.subscription_id),
        ]);
        if (str(s.invoice_id)) {
          await run("UPDATE invoices SET invoice_status = 'Cancelled', outstanding_amount = 0 WHERE invoice_id = ?", [str(s.invoice_id)]);
        }
        await appendAudit("admin", "admin", "CANCEL_AUTO_RENEWAL", "MemberSubscription", str(s.subscription_id), "PENDING", "CANCELLED", `Member moved to ${st}`);
      } else if (!cancelled) {
        await run("UPDATE member_subscriptions SET auto_renew = 'false', updated_at = ? WHERE subscription_id = ?", [nowIst(), str(s.subscription_id)]);
      }
    }
  }
  await appendAudit("admin", "admin", "UPDATE_MEMBER_PIPELINE", "Member", memberId, str(existing[0].member_status), st, "");
  return { ok: true, message: "Pipeline updated to " + st + "." };
}

async function listMemberSubscriptions() {
  await refreshSubscriptionStatuses();
  const subs = await rows("SELECT * FROM member_subscriptions ORDER BY expiry_date");
  const members = await rows("SELECT member_id, full_name, mobile, email FROM members");
  const memberById: Record<string, Record<string, unknown>> = {};
  for (const m of members) memberById[str(m.member_id)] = m;
  const result = subs.map((s) => {
    const m = memberById[str(s.member_id)] || {};
    const cancelled = str(s.status).toUpperCase() === "CANCELLED" || str(s.payment_status).toUpperCase() === "CANCELLED";
    return {
      ...s,
      member_name: str(m.full_name),
      mobile: str(m.mobile),
      email: str(m.email),
      days_left: cancelled ? null : daysLeft(s.expiry_date),
      outstanding: Math.max(0, num(s.fee_amount) - num(s.amount_paid)),
    };
  });
  return { ok: true, subscriptions: result };
}

async function renewMemberSubscription(subscriptionId: string, payload: Payload) {
  await ensureSchema();
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const old = allSubs.find((s) => str(s.subscription_id) === str(subscriptionId));
  if (!old) return { ok: false, message: "Subscription not found." };
  let startDate = str(payload.startDate);
  if (!startDate) {
    const oldExpiry = str(old.expiry_date);
    const today = todayIst();
    startDate = oldExpiry && oldExpiry >= today ? addDaysYmd(oldExpiry, 1) : today;
  }
  const packageId = str(payload.packageId || payload.package_id || old.package_id || "").trim();
  const pkg = packageId ? await getPackageById(packageId) : null;
  const planName = str(payload.planName || (pkg ? str(pkg.package_name) : "") || old.plan_name);
  let durationMonths = payload.durationMonths !== undefined ? num(payload.durationMonths) : num(old.duration_months);
  let durationDays = payload.durationDays !== undefined ? num(payload.durationDays) : num(old.duration_days);
  let validityDays = payload.validityDays !== undefined ? num(payload.validityDays) : pkg ? num(pkg.validity_days) : 0;
  if (pkg && payload.durationMonths === undefined && payload.durationDays === undefined) {
    if (str(pkg.duration_unit) === "month") {
      durationMonths = num(pkg.duration_value) || 1;
      durationDays = 0;
    } else {
      durationDays = num(pkg.duration_value) || 30;
      durationMonths = 0;
    }
  }
  if (payload.validityDays === undefined && pkg && num(pkg.validity_days) > 0) validityDays = num(pkg.validity_days);
  const feeAmount =
    payload.feeAmount !== undefined && payload.feeAmount !== ""
      ? num(payload.feeAmount)
      : pkg
        ? num(pkg.final_price)
        : num(old.fee_amount);
  return createSubscriptionCore({
    memberId: old.member_id,
    packageId,
    planName,
    durationMonths,
    durationDays,
    validityDays,
    feeAmount,
    amountPaid: payload.amountPaid !== undefined && payload.amountPaid !== "" ? num(payload.amountPaid) : 0,
    startDate,
    paymentMethod: payload.paymentMethod || old.payment_method || "Cash",
    paymentReference: payload.paymentReference || "",
    recordedBy: payload.recordedBy || "admin",
    notes: payload.notes || "Renewal",
    autoRenew: payload.autoRenew !== false && str(payload.autoRenew) !== "false",
    renewedFrom: str(old.subscription_id),
    renewalKind: "MANUAL",
    dueDate: payload.dueDate || "",
  });
}

async function updateSubscriptionStatus(subscriptionId: string, status: string, reason?: string) {
  await ensureSchema();
  const st = str(status).toUpperCase();
  if (["ACTIVE", "CANCELLED"].indexOf(st) === -1) return { ok: false, message: "Invalid status." };
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const sub = allSubs.find((s) => str(s.subscription_id) === str(subscriptionId));
  if (!sub) return { ok: false, message: "Subscription not found." };
  if (st === "CANCELLED") {
    await run("UPDATE member_subscriptions SET status = 'CANCELLED', cancelled_reason = ?, auto_renew = 'false', updated_at = ? WHERE subscription_id = ?", [str(reason || "Cancelled by admin"), nowIst(), str(subscriptionId)]);
  } else {
    const derived = deriveSubscriptionStatusFrom({ ...sub, status: "ACTIVE" });
    await run("UPDATE member_subscriptions SET status = ?, cancelled_reason = '', updated_at = ? WHERE subscription_id = ?", [derived, nowIst(), str(subscriptionId)]);
  }
  await appendAudit("admin", "admin", st === "CANCELLED" ? "CANCEL_SUBSCRIPTION" : "REACTIVATE_SUBSCRIPTION", "MemberSubscription", str(subscriptionId), str(sub.status), st, str(reason || ""));
  return { ok: true, message: `Subscription ${st === "CANCELLED" ? "cancelled" : "reactivated"}.` };
}

async function voidSubscription(payload: Payload) {
  await ensureSchema();
  const id = str(payload.subscriptionId ?? payload.subscription_id);
  const reason = str(payload.reason || "").trim();
  if (!id) return { ok: false, message: "Subscription ID is required." };
  if (!reason) return { ok: false, message: "Reason is required to void a subscription." };
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const sub = allSubs.find((s) => str(s.subscription_id) === id);
  if (!sub) return { ok: false, message: "Subscription not found." };
  await run("UPDATE member_subscriptions SET status = 'CANCELLED', payment_status = 'CANCELLED', cancelled_reason = ?, auto_renew = 'false', updated_at = ? WHERE subscription_id = ?", [reason, nowIst(), id]);
  if (str(sub.invoice_id)) {
    await run("UPDATE invoices SET invoice_status = 'Cancelled', outstanding_amount = 0 WHERE invoice_id = ?", [str(sub.invoice_id)]);
  }
  if (str(sub.renewed_from)) {
    await run("UPDATE member_subscriptions SET auto_renew = 'false' WHERE subscription_id = ?", [str(sub.renewed_from)]);
  }
  await appendAudit("admin", "admin", "VOID_SUBSCRIPTION", "MemberSubscription", id, `${str(sub.payment_status)}/${str(sub.amount_paid)}`, "VOIDED", reason);
  return { ok: true, message: "Subscription voided. It is excluded from collected and outstanding." };
}

async function deleteSubscription(payload: Payload) {
  await ensureSchema();
  const id = str(payload.subscriptionId ?? payload.subscription_id);
  const reason = str(payload.reason || "").trim();
  if (!id) return { ok: false, message: "Subscription ID is required." };
  if (!reason) return { ok: false, message: "Reason is required to delete a subscription." };
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const sub = allSubs.find((s) => str(s.subscription_id) === id);
  if (!sub) return { ok: false, message: "Subscription not found." };
  const paid = num(sub.amount_paid);
  const isCancelled = str(sub.status).toUpperCase() === "CANCELLED" || str(sub.payment_status).toUpperCase() === "CANCELLED";
  if ((paid > 0 || str(sub.payment_status).toUpperCase() === "PAID") && !isCancelled) {
    return { ok: false, message: "Paid subscriptions cannot be deleted. Use Void instead to preserve the audit trail." };
  }
  if (str(sub.invoice_id)) {
    await run("DELETE FROM invoice_items WHERE invoice_id = ?", [str(sub.invoice_id)]);
    await run("DELETE FROM invoices WHERE invoice_id = ?", [str(sub.invoice_id)]);
  }
  await run("DELETE FROM member_subscriptions WHERE subscription_id = ?", [id]);
  if (str(sub.renewed_from)) {
    await run("UPDATE member_subscriptions SET auto_renew = 'false' WHERE subscription_id = ?", [str(sub.renewed_from)]);
  }
  await appendAudit("admin", "admin", "DELETE_SUBSCRIPTION", "MemberSubscription", id, `${str(sub.plan_name)} ${str(sub.fee_amount)}`, "DELETED", reason);
  return { ok: true, message: "Subscription deleted." };
}

async function recordSubscriptionPayment(payload: Payload) {
  await ensureSchema();
  const id = str(payload.subscriptionId ?? payload.subscription_id);
  const amount = num(payload.amountPaid ?? payload.amount);
  const method = str(payload.paymentMethod || "Cash");
  const reference = str(payload.paymentReference || "");
  const recordedBy = str(payload.recordedBy || "admin");
  if (!id) return { ok: false, message: "Subscription ID is required." };
  if (amount <= 0) return { ok: false, message: "Payment amount must be greater than zero." };
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const sub = allSubs.find((s) => str(s.subscription_id) === id);
  if (!sub) return { ok: false, message: "Subscription not found." };
  if (str(sub.status).toUpperCase() === "CANCELLED") return { ok: false, message: "Cannot record payment on a cancelled/void subscription." };
  const fee = num(sub.fee_amount);
  const currentPaid = num(sub.amount_paid);
  const newPaid = Math.min(fee, currentPaid + amount);
  const paymentStatus = newPaid >= fee ? "PAID" : newPaid > 0 ? "PARTIAL" : "PENDING";
  const newStatus = deriveSubscriptionStatusFrom({ ...sub, payment_status: paymentStatus });
  await run("UPDATE member_subscriptions SET amount_paid = ?, payment_status = ?, status = ?, payment_method = ?, updated_at = ? WHERE subscription_id = ?", [newPaid, paymentStatus, newStatus, method, nowIst(), id]);
  const invoiceId = str(sub.invoice_id);
  if (invoiceId) await updateInvoicePaid(invoiceId, fee, newPaid);
  const paymentId = await insertPaymentRow({
    memberId: str(sub.member_id),
    subscriptionId: id,
    invoiceId,
    amountDue: fee,
    amountPaid: amount,
    paymentStatus: newStatus === "PAID" ? "PAID" : "PARTIAL",
    paymentMethod: method,
    paymentReference: reference,
    paymentDate: str(payload.paymentDate || todayIst()),
    recordedBy,
  });
  await appendAudit(recordedBy, "admin", "RECORD_SUBSCRIPTION_PAYMENT", "MemberSubscription", id, String(currentPaid), String(newPaid), method);
  return {
    ok: true,
    message: paymentStatus === "PAID" ? "Payment confirmed. Subscription is paid." : "Partial payment recorded. Balance is outstanding.",
    paymentId,
    subscriptionId: id,
    amountPaid: newPaid,
    outstanding: Math.max(0, fee - newPaid),
    paymentStatus,
    status: newStatus,
  };
}

async function listMembershipPipeline() {
  await refreshSubscriptionStatuses();
  const members = await rows("SELECT * FROM members");
  const subs = await rows("SELECT * FROM member_subscriptions");
  const admissions = await rows("SELECT * FROM admissions");

  const admissionByMember: Record<string, Record<string, unknown>> = {};
  for (const a of admissions) admissionByMember[str(a.member_id)] = a;

  const subsByMember: Record<string, Record<string, unknown>[]> = {};
  for (const s of subs) {
    const key = str(s.member_id);
    if (!subsByMember[key]) subsByMember[key] = [];
    subsByMember[key].push(s);
  }

  const result = members.map((m) => {
    const adm = admissionByMember[str(m.member_id)] || {};
    const sub = pickPrimarySubscription(subsByMember[str(m.member_id)] || []);
    const cancelled = sub ? str(sub.status).toUpperCase() === "CANCELLED" || str(sub.payment_status).toUpperCase() === "CANCELLED" : true;
    return {
      member_id: m.member_id,
      full_name: m.full_name,
      mobile: m.mobile,
      email: m.email,
      joining_date: m.joining_date,
      fitness_goal: m.fitness_goal,
      batch: str(m.batch || adm.batch || ""),
      pipeline_status: normalizePipelineStage(m.member_status),
      emergency_contact_name: str(adm.emergency_contact_name),
      emergency_contact_phone: str(adm.emergency_contact_phone),
      liability_accepted: str(adm.liability_accepted),
      subscription_id: sub ? sub.subscription_id : "",
      plan_name: sub ? sub.plan_name : "",
      start_date: sub ? sub.start_date : "",
      expiry_date: sub ? sub.expiry_date : "",
      subscription_status: sub ? sub.status : "",
      payment_status: sub ? sub.payment_status : "",
      fee_amount: sub ? sub.fee_amount : "",
      amount_paid: sub ? sub.amount_paid : "",
      days_left: sub && !cancelled ? daysLeft(sub.expiry_date) : "",
    };
  });
  return { ok: true, members: result };
}

async function getMembershipSummary() {
  await refreshSubscriptionStatuses();
  const subs = await rows("SELECT * FROM member_subscriptions");
  const members = await rows("SELECT member_status FROM members");
  let activeSubs = 0;
  let expiringSoon = 0;
  let expired = 0;
  let pendingPayment = 0;
  let collected = 0;
  let outstanding = 0;
  for (const sub of subs) {
    const status = str(sub.status).toUpperCase();
    const pay = str(sub.payment_status).toUpperCase();
    if (status === "CANCELLED" || pay === "CANCELLED") continue;
    if (pay === "PAID") {
      if (status === "ACTIVE" || status === "EXPIRING_SOON" || status === "SCHEDULED") {
        activeSubs++;
        if (status === "EXPIRING_SOON") expiringSoon++;
      } else if (status === "EXPIRED") expired++;
    } else {
      pendingPayment++;
    }
    collected += num(sub.amount_paid);
    outstanding += Math.max(0, num(sub.fee_amount) - num(sub.amount_paid));
  }
  let activeMembers = 0;
  let onBreak = 0;
  let discontinued = 0;
  for (const m of members) {
    const stage = normalizePipelineStage(m.member_status);
    if (stage === "ON_BREAK") onBreak++;
    else if (stage === "DISCONTINUED") discontinued++;
    else activeMembers++;
  }
  return {
    ok: true,
    activeSubscriptions: activeSubs,
    expiringSoon,
    expiredSubscriptions: expired,
    pendingPayment,
    totalCollected: collected,
    outstanding,
    activeMembers,
    onBreak,
    discontinued,
  };
}

/* ================= ROUTER ================= */
export async function tryTursoAction(payload: Payload): Promise<ActionResult | null> {
  if (!isTursoConfigured()) return null;
  const action = str(payload.action);
  try {
    await ensureSchema();
    switch (action) {
      case "getPackages":
      case "listPackagesAdmin":
        return { ok: true, status: 200, data: await getPackages() };
      case "savePackage":
        return { ok: true, status: 200, data: await savePackage((payload.package as Payload) || payload) };
      case "saveCms":
        return { ok: true, status: 200, data: await saveCmsDataToTurso((payload.data as Payload) || {}) };
      case "validateAdmin":
        return { ok: true, status: 200, data: await validateAdminCredentialsTurso(str(payload.username), str(payload.password)) ? { ok: true, message: "Valid credentials" } : { ok: false, message: "Invalid credentials" } };
      case "setAdminCredentials":
        return { ok: true, status: 200, data: await setAdminCredentialsTurso(str(payload.username), str(payload.password)) };
      case "addAdminUser":
        return { ok: true, status: 200, data: await addAdminUserTurso(str(payload.email)) };
      case "createLead":
        return { ok: true, status: 200, data: await createLead(payload) };
      case "listLeads":
        return { ok: true, status: 200, data: await listLeads() };
      case "updateLeadStage":
        return { ok: true, status: 200, data: await updateLeadStage(str(payload.leadId), str(payload.stage), payload.assignedTo !== undefined ? str(payload.assignedTo) : undefined) };
      case "addLeadNote":
        return { ok: true, status: 200, data: await addLeadNote(payload) };
      case "listLeadNotes":
        return { ok: true, status: 200, data: await listLeadNotes(str(payload.leadId)) };
      case "createAdmission":
        return { ok: true, status: 200, data: await createAdmission(payload) };
      case "listAdmissions":
        return { ok: true, status: 200, data: await listAdmissions() };
      case "updateMemberPipeline":
        return { ok: true, status: 200, data: await updateMemberPipeline(str(payload.memberId), str(payload.stage)) };
      case "listMemberSubscriptions":
        return { ok: true, status: 200, data: await listMemberSubscriptions() };
      case "createMemberSubscription":
        return { ok: true, status: 200, data: await createSubscriptionCore(payload) };
      case "renewMemberSubscription":
        return { ok: true, status: 200, data: await renewMemberSubscription(str(payload.subscriptionId), (payload.plan as Payload) || {}) };
      case "updateSubscriptionStatus":
        return { ok: true, status: 200, data: await updateSubscriptionStatus(str(payload.subscriptionId), str(payload.status), payload.reason !== undefined ? str(payload.reason) : undefined) };
      case "voidSubscription":
        return { ok: true, status: 200, data: await voidSubscription(payload) };
      case "deleteSubscription":
        return { ok: true, status: 200, data: await deleteSubscription(payload) };
      case "recordSubscriptionPayment":
        return { ok: true, status: 200, data: await recordSubscriptionPayment(payload) };
      case "processAutoRenewals":
        return { ok: true, status: 200, data: await processAutoRenewals(payload) };
      case "listMembershipPipeline":
        return { ok: true, status: 200, data: await listMembershipPipeline() };
      case "getMembershipSummary":
        return { ok: true, status: 200, data: await getMembershipSummary() };
      case "saveSubmission":
        return { ok: true, status: 200, data: await saveSubmission(payload) };
      case "submitTrial":
        return { ok: true, status: 200, data: await submitTrial(payload) };
      case "getRegistrations":
        return { ok: true, status: 200, data: await getRegistrations() };
      case "getTrialUsers":
        return { ok: true, status: 200, data: await getTrialUsers() };
      case "getPaymentUsers":
        return { ok: true, status: 200, data: await getPaymentUsers() };
      case "getPersonalTrainingUsers":
        return { ok: true, status: 200, data: await getPersonalTrainingUsers() };
      case "deleteUser":
        return { ok: true, status: 200, data: await deleteUser(str(payload.sheetName || "Submissions"), num(payload.rowIndex)) };
      case "updatePaymentStatus":
        return { ok: true, status: 200, data: await updatePaymentStatus(num(payload.rowIndex), str(payload.paidStatus || "UNPAID")) };
      case "initializeLapTabs":
        return { ok: true, status: 200, data: await initializeLapTabs() };
      case "createWorkoutPurchase":
        return { ok: true, status: 200, data: await createWorkoutPurchase(payload) };
      case "createNutritionPurchase":
        return { ok: true, status: 200, data: await createNutritionPurchase(payload) };
      case "createComboPurchase":
        return { ok: true, status: 200, data: await createComboPurchase(payload) };
      case "createShakeRequest":
        return { ok: true, status: 200, data: await createShakeRequest(payload) };
      case "cancelShakeRequest":
        return { ok: true, status: 200, data: await cancelShakeRequest(str(payload.requestId), payload.memberId !== undefined ? str(payload.memberId) : undefined) };
      case "listShakeRequests":
        return { ok: true, status: 200, data: await listShakeRequests(payload.status !== undefined ? str(payload.status) : undefined) };
      case "approveShakeRequest":
        return { ok: true, status: 200, data: await approveShakeRequest(str(payload.requestId), str(payload.approvedBy)) };
      case "rejectShakeRequest":
        return { ok: true, status: 200, data: await rejectShakeRequest(str(payload.requestId), str(payload.reason), str(payload.rejectedBy)) };
      case "redeemShakeDirect":
        return { ok: true, status: 200, data: await redeemShakeDirect(payload) };
      case "reverseShakeTransaction":
        return { ok: true, status: 200, data: await reverseShakeTransaction(str(payload.transactionId), str(payload.reason), str(payload.adminId)) };
      case "getSubscriptionCard":
        return { ok: true, status: 200, data: await getSubscriptionCard(str(payload.subscriptionId)) };
      case "recordPayment":
        return { ok: true, status: 200, data: await recordPayment(payload) };
      case "publishPolicy":
        return { ok: true, status: 200, data: await publishPolicy(str(payload.policyType), payload.content, str(payload.publishedBy)) };
      case "getPublishedPolicy":
        return { ok: true, status: 200, data: await getPublishedPolicy(str(payload.policyType)) };
      case "policyVersionHistory":
        return { ok: true, status: 200, data: await policyVersionHistory(payload.policyType !== undefined ? str(payload.policyType) : undefined) };
      case "acceptPolicy":
        return { ok: true, status: 200, data: await acceptPolicy(payload) };
      case "queueNotification":
        return { ok: true, status: 200, data: await queueNotification(payload) };
      case "listEmailQueue":
        return { ok: true, status: 200, data: await listEmailQueue() };
      case "unsubscribeEmail":
        return { ok: true, status: 200, data: await unsubscribeEmail(str(payload.email), str(payload.source)) };
      case "listMembers":
        return { ok: true, status: 200, data: await listMembers() };
      case "getAuditLogs":
        return { ok: true, status: 200, data: await getAuditLogs() };
      case "computeLateFee":
        return { ok: true, status: 200, data: await computeLateFee(str(payload.dueDate), payload.asOfDate !== undefined ? str(payload.asOfDate) : undefined) };
      case "getDashboardSummary":
        return { ok: true, status: 200, data: await getDashboardSummary(payload.asOfDate !== undefined ? str(payload.asOfDate) : undefined) };
      case "getReports":
        return { ok: true, status: 200, data: await getReports(payload.type !== undefined ? str(payload.type) : undefined) };
      case "getMemberDashboard":
        return { ok: true, status: 200, data: await getMemberDashboard(str(payload.memberId)) };
      case "getInvoice":
        return { ok: true, status: 200, data: await getInvoiceRow(str(payload.invoiceId)) };
      case "saveMemberPhoto":
        return { ok: true, status: 200, data: await saveMemberPhoto(payload) };
      case "getMemberPhoto":
        return { ok: true, status: 200, data: await getMemberPhoto(str(payload.memberId)) };
      case "updateAdmission":
        return { ok: true, status: 200, data: await updateAdmission(payload) };
      case "deleteAdmission":
        return { ok: true, status: 200, data: await deleteAdmission(payload) };
      case "getAdmission":
        return { ok: true, status: 200, data: await getAdmissionData(payload) };
      case "updateMemberBatch":
        return { ok: true, status: 200, data: await updateMemberBatch(payload) };
      case "listAttendance":
        return { ok: true, status: 200, data: await listAttendance(payload) };
      case "markAttendance":
        return { ok: true, status: 200, data: await markAttendance(payload) };
      case "bulkMarkAttendance":
        return { ok: true, status: 200, data: await bulkMarkAttendance(payload) };
      case "getAttendanceSummary":
        return { ok: true, status: 200, data: await getAttendanceSummary(payload) };
      case "getAttendanceHistory":
        return { ok: true, status: 200, data: await getAttendanceHistory(payload) };
      case "getMonthlyAttendanceReport":
        return { ok: true, status: 200, data: await getMonthlyAttendanceReport(payload) };
      case "addHoliday":
        return { ok: true, status: 200, data: await addHoliday(payload) };
      case "listHolidays":
        return { ok: true, status: 200, data: await listHolidays() };
      case "removeHoliday":
        return { ok: true, status: 200, data: await removeHoliday(payload) };
      case "listEvents":
        return { ok: true, status: 200, data: await listEvents() };
      case "getEvent":
        return { ok: true, status: 200, data: await getEventById(str(payload.eventId)) };
      case "getPublicEvent":
        return { ok: true, status: 200, data: await getPublicEvent(str(payload.slug)) };
      case "createEvent":
        return { ok: true, status: 200, data: await createEvent(payload) };
      case "updateEvent":
        return { ok: true, status: 200, data: await updateEvent(payload) };
      case "deleteEvent":
        return { ok: true, status: 200, data: await deleteEvent(payload) };
      case "registerForEvent":
        return { ok: true, status: 200, data: await registerForEvent(payload) };
      case "listEventRegistrations":
        return { ok: true, status: 200, data: await listEventRegistrations(payload) };
      case "approveEventRegistration":
        return { ok: true, status: 200, data: await approveEventRegistration(payload) };
      case "rejectEventRegistration":
        return { ok: true, status: 200, data: await rejectEventRegistration(payload) };
      default:
        return null;
    }
  } catch (error) {
    console.error("Turso action error:", action, error);
    return { ok: false, status: 500, data: { ok: false, message: error instanceof Error ? error.message : "Database error." } };
  }
}

/* ================= SCHEMA + HELPERS ================= */
async function ensureColumnExists(table: string, column: string, type: string): Promise<void> {
  const info = await rows(`PRAGMA table_info(${q(table)})`);
  if (!info.some((r) => str(r.name) === column)) {
    await run(`ALTER TABLE ${q(table)} ADD COLUMN ${q(column)} ${type}`);
  }
}

let schemaPromise: Promise<void> | null = null;
async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await run("CREATE TABLE IF NOT EXISTS admin_users (email TEXT PRIMARY KEY, created_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS admin_otps (email TEXT, otp_hash TEXT, salt TEXT, expires_at TEXT, used TEXT, created_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS admin_credentials (username TEXT PRIMARY KEY, password_hash TEXT, salt TEXT, algo TEXT, created_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS idempotency_keys (idempotency_key TEXT PRIMARY KEY, result_json TEXT, created_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS auth_otp (otp_request_id TEXT, member_id TEXT, email TEXT, otp_hash TEXT, created_at TEXT, expires_at TEXT, failed_attempts INTEGER, used_at TEXT, status TEXT)");
      await run("CREATE TABLE IF NOT EXISTS user_sessions (session_id TEXT, member_id TEXT, session_token_hash TEXT, created_at TEXT, expires_at TEXT, last_activity TEXT, revoked_at TEXT, status TEXT)");
      await run("CREATE TABLE IF NOT EXISTS member_photos (member_id TEXT PRIMARY KEY, filename TEXT, content_type TEXT, photo_base64 TEXT, updated_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS member_attendance (attendance_id TEXT PRIMARY KEY, member_id TEXT, attendance_date TEXT, status TEXT, batch TEXT, marked_by TEXT, marked_at TEXT, notes TEXT)");
      await run("CREATE UNIQUE INDEX IF NOT EXISTS idx_member_attendance_unique ON member_attendance(member_id, attendance_date)");
      await run("CREATE INDEX IF NOT EXISTS idx_member_attendance_date ON member_attendance(attendance_date)");
      await run("CREATE INDEX IF NOT EXISTS idx_member_attendance_batch ON member_attendance(batch)");
      await run("CREATE TABLE IF NOT EXISTS events (event_id TEXT PRIMARY KEY, slug TEXT UNIQUE, title TEXT, description TEXT, event_date TEXT, event_time TEXT, venue TEXT, price INTEGER, upi_id TEXT, upi_payee_name TEXT, upi_note TEXT, capacity INTEGER, active TEXT, created_at TEXT, updated_at TEXT)");
      await run("CREATE TABLE IF NOT EXISTS event_registrations (registration_id TEXT PRIMARY KEY, event_id TEXT, full_name TEXT, mobile TEXT, email TEXT, quantity INTEGER, amount INTEGER, payment_status TEXT, payment_reference TEXT, payment_note TEXT, status TEXT, rejection_reason TEXT, reviewed_by TEXT, reviewed_at TEXT, created_at TEXT)");
      await run("CREATE INDEX IF NOT EXISTS idx_event_registrations_event ON event_registrations(event_id)");
      await run("CREATE INDEX IF NOT EXISTS idx_event_registrations_mobile ON event_registrations(mobile)");
      await run("CREATE TABLE IF NOT EXISTS attendance_holidays (holiday_id TEXT PRIMARY KEY, holiday_date TEXT, batch TEXT, reason TEXT, created_by TEXT, created_at TEXT)");
      await run("CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_holidays_unique ON attendance_holidays(holiday_date, batch)");
      await ensureColumnExists("members", "batch", "TEXT");
      await ensureColumnExists("admissions", "batch", "TEXT");
      await ensureColumnExists("packages", "validity_days", "INTEGER");
      await ensureColumnExists("member_subscriptions", "package_id", "TEXT");
      await ensureColumnExists("member_subscriptions", "auto_renew", "TEXT");
      await ensureColumnExists("member_subscriptions", "renewed_from", "TEXT");
      await ensureColumnExists("member_subscriptions", "renewal_kind", "TEXT");
      await ensureColumnExists("member_subscriptions", "due_date", "TEXT");
      await ensureColumnExists("member_subscriptions", "renewal_notified_at", "TEXT");
      await ensureColumnExists("member_subscriptions", "renewal_reminder_last_sent_date", "TEXT");
      await ensureColumnExists("member_subscriptions", "cancelled_reason", "TEXT");
      await ensureColumnExists("member_subscriptions", "invoice_id", "TEXT");
      await run("UPDATE packages SET validity_days = CAST(duration_value AS INTEGER) WHERE (validity_days IS NULL OR validity_days = 0) AND duration_unit = 'day'");
      await run("DELETE FROM member_subscriptions WHERE rowid NOT IN (SELECT MIN(rowid) FROM member_subscriptions GROUP BY subscription_id)");
      await run("CREATE UNIQUE INDEX IF NOT EXISTS idx_member_subscriptions_id ON member_subscriptions(subscription_id)");
      const admins = await rows("SELECT email FROM admin_users");
      if (admins.length === 0) {
        for (const e of ["sayaliwani97@gmail.com", "parin11@gmail.com"]) {
          await run("INSERT OR IGNORE INTO admin_users (email, created_at) VALUES (?,?)", [e, nowIst()]);
        }
      }
    })().catch((e) => {
      schemaPromise = null;
      throw e;
    });
  }
  await schemaPromise;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}
function randomSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

function normalizeIdentity(v: unknown): string {
  return str(v).toLowerCase().replace(/[^a-z0-9]/g, "");
}
function isLapSubmission(payload: Payload, data: Payload): boolean {
  if (str(payload.formType).toLowerCase() !== "weight_loss_program") return false;
  const program = str(data.program).toLowerCase();
  const planName = str(data.planName).toLowerCase();
  return program.includes("lap") || planName.includes("lap");
}

async function getSetting(key: string): Promise<string> {
  const list = await rows("SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1", [key]);
  return list.length ? str(list[0].setting_value) : "";
}
async function getSettingNumber(key: string, fallback: number): Promise<number> {
  const raw = await getSetting(key);
  if (raw === "") return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

async function findIdempotent(key: string): Promise<Record<string, unknown> | null> {
  if (!key) return null;
  const list = await rows("SELECT result_json FROM idempotency_keys WHERE idempotency_key = ? LIMIT 1", [key]);
  if (!list.length) return null;
  try {
    return JSON.parse(str(list[0].result_json)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
async function saveIdempotent(key: string, result: Record<string, unknown>): Promise<void> {
  if (!key) return;
  await run(
    "INSERT INTO idempotency_keys (idempotency_key, result_json, created_at) VALUES (?,?,?) ON CONFLICT(idempotency_key) DO UPDATE SET result_json=excluded.result_json, created_at=excluded.created_at",
    [key, JSON.stringify(result), nowIst()]
  );
}

/* ================= CMS ================= */
export async function getCmsDataFromTurso(): Promise<Record<string, unknown> | null> {
  if (!isTursoConfigured()) return null;
  try {
    const list = await rows("SELECT key, value FROM cms");
    const out: Record<string, unknown> = {};
    for (const r of list) {
      const key = str(r.key);
      if (!key) continue;
      const raw = str(r.value);
      try {
        out[key] = JSON.parse(raw);
      } catch {
        out[key] = raw;
      }
    }
    return out;
  } catch {
    return null;
  }
}
export async function saveCmsDataToTurso(data: Payload): Promise<{ ok: boolean; message: string }> {
  await ensureSchema();
  const keys = Object.keys(data);
  for (const key of keys) {
    const value = data[key];
    const json = typeof value === "string" ? value : JSON.stringify(value);
    await run("DELETE FROM cms WHERE key = ?", [key]);
    await run("INSERT INTO cms (key, value) VALUES (?,?)", [key, json]);
  }
  return { ok: true, message: "CMS saved." };
}

/* ================= ADMIN AUTH ================= */
export async function requestAdminOtpCore(email: string): Promise<{ ok: boolean; otp?: string; message: string }> {
  await ensureSchema();
  const norm = normEmail(email);
  const admins = await rows("SELECT email FROM admin_users WHERE email = ? LIMIT 1", [norm]);
  if (!admins.length) return { ok: false, message: "Email not authorized for admin access." };
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const salt = randomSalt();
  const otpHash = sha256Hex(otp + ":" + salt);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  await run("INSERT INTO admin_otps (email, otp_hash, salt, expires_at, used, created_at) VALUES (?,?,?,?,?,?)", [
    norm,
    otpHash,
    salt,
    expiresAt,
    "false",
    nowIst(),
  ]);
  return { ok: true, otp, message: "OTP sent to " + norm };
}
export async function verifyAdminOtpCore(email: string, otp: string): Promise<{ ok: boolean; message: string }> {
  await ensureSchema();
  const norm = normEmail(email);
  const list = await rows("SELECT rowid AS rid, otp_hash, salt, expires_at, used FROM admin_otps WHERE email = ? AND used = 'false' ORDER BY rowid DESC", [norm]);
  for (const r of list) {
    if (new Date(str(r.expires_at)).getTime() < Date.now()) continue;
    if (sha256Hex(str(otp) + ":" + str(r.salt)) === str(r.otp_hash)) {
      await run("UPDATE admin_otps SET used = 'true' WHERE rowid = ?", [Number(r.rid)]);
      return { ok: true, message: "OTP verified." };
    }
  }
  return { ok: false, message: "Invalid or expired OTP." };
}
export async function addAdminUserTurso(email: string): Promise<{ ok: boolean; message: string }> {
  await ensureSchema();
  const norm = normEmail(email);
  if (!norm) return { ok: false, message: "Email required." };
  const existing = await rows("SELECT email FROM admin_users WHERE email = ? LIMIT 1", [norm]);
  if (existing.length) return { ok: true, message: "Admin already exists." };
  await run("INSERT INTO admin_users (email, created_at) VALUES (?,?)", [norm, nowIst()]);
  return { ok: true, message: "Admin added." };
}
export async function setAdminCredentialsTurso(username: string, password: string): Promise<{ ok: boolean; message: string }> {
  await ensureSchema();
  const user = username.trim();
  if (!user) return { ok: false, message: "Username is required." };
  if (password.length < 6) return { ok: false, message: "Password must be at least 6 characters." };
  const salt = randomSalt();
  const hash = sha256Hex(password + ":" + salt);
  const existing = await rows("SELECT username FROM admin_credentials WHERE username = ? LIMIT 1", [user]);
  if (existing.length) {
    await run("UPDATE admin_credentials SET password_hash = ?, salt = ?, algo = ? WHERE username = ?", [hash, salt, "sha256", user]);
  } else {
    await run("INSERT INTO admin_credentials (username, password_hash, salt, algo, created_at) VALUES (?,?,?,?,?)", [user, hash, salt, "sha256", nowIst()]);
  }
  return { ok: true, message: "Admin credentials saved." };
}
export async function validateAdminCredentialsTurso(username: string, password: string): Promise<boolean> {
  await ensureSchema();
  const list = await rows("SELECT password_hash, salt FROM admin_credentials WHERE username = ? LIMIT 1", [username.trim()]);
  if (!list.length) return false;
  return sha256Hex(password + ":" + str(list[0].salt)) === str(list[0].password_hash);
}

/* ================= SUBMISSIONS / TRIAL / LEGACY ================= */
async function insertTrialUser(data: Payload, submittedAt: string) {
  await run(
    "INSERT INTO trial_users (timestamp, name, email, phone, age, interests, submittedAt) VALUES (?,?,?,?,?,?,?)",
    [nowIst(), str(data.name), str(data.email), str(data.phone), str(data.age), str(data.interests || data.goal || data.batch), submittedAt]
  );
}
async function insertPersonalTrainingLead(payload: Payload, data: Payload) {
  await run(
    "INSERT INTO personal_training (timestamp, submittedAt, name, phone, email, goal, preferredSlot, notes, planName, planPrice, dataJson) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    [nowIst(), str(payload.submittedAt), str(data.name), str(data.phone), str(data.email), str(data.goal), str(data.preferredSlot), str(data.notes), str(data.planName), str(data.planPrice), JSON.stringify(data)]
  );
}
async function insertLapRegistration(payload: Payload, data: Payload) {
  await run(
    "INSERT INTO lap_registrations (timestamp, submittedAt, name, phone, email, program, planName, startDate, endDate, numberOfDays, lapCharges, shakeCharges, comboPrice, goal, notes, dataJson) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [nowIst(), str(payload.submittedAt), str(data.name), str(data.phone), str(data.email), str(data.program), str(data.planName), str(data.startDate), str(data.endDate), num(data.numberOfDays), num(data.lapCharges), num(data.shakeCharges), num(data.comboPrice), str(data.goal), str(data.notes), JSON.stringify(data)]
  );
}

async function saveSubmission(payload: Payload) {
  const data = (payload.data && typeof payload.data === "object" ? payload.data : {}) as Payload;
  const formType = str(payload.formType);
  const rowArgs = [
    nowIst(),
    formType,
    str(payload.source),
    str(payload.submittedAt),
    str(data.name),
    str(data.phone),
    str(data.email),
    str(data.program),
    str(data.planName),
    str(data.planPrice),
    str(data.batch),
    str(data.goal),
    str(data.notes),
    JSON.stringify(data),
    "UNPAID",
  ];
  const lap = isLapSubmission(payload, data);
  const email = normalizeIdentity(data.email);
  const phone = normalizeIdentity(data.phone);
  let updated = false;
  if (!lap && (email || phone)) {
    const existing = await rows("SELECT rowid AS rid, email, phone FROM submissions WHERE lower(formType) = lower(?)", [formType]);
    for (const ex of existing) {
      if ((email && normalizeIdentity(ex.email) === email) || (phone && normalizeIdentity(ex.phone) === phone)) {
        await run(
          "UPDATE submissions SET timestamp=?, formType=?, source=?, submittedAt=?, name=?, phone=?, email=?, program=?, planName=?, planPrice=?, batch=?, goal=?, notes=?, dataJson=?, paidStatus=? WHERE rowid=?",
          [...rowArgs, Number(ex.rid)]
        );
        updated = true;
        break;
      }
    }
  }
  if (!updated) {
    await run(
      "INSERT INTO submissions (timestamp, formType, source, submittedAt, name, phone, email, program, planName, planPrice, batch, goal, notes, dataJson, paidStatus) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      rowArgs
    );
  }
  if (formType.toLowerCase() === "trial") {
    await insertTrialUser(data, str(payload.submittedAt));
  }
  if (lap) await insertLapRegistration(payload, data);
  if (formType.toLowerCase() === "personal_training") await insertPersonalTrainingLead(payload, data);
  return { ok: true, message: "Submission saved." };
}

async function submitTrial(payload: Payload) {
  const data = (payload.data && typeof payload.data === "object" ? payload.data : payload) as Payload;
  await insertTrialUser(data, str(data.submittedAt || payload.submittedAt));
  return { ok: true, message: "Trial submitted." };
}

function registrationFromRow(r: Record<string, unknown>) {
  let details: Payload = {};
  try {
    details = JSON.parse(str(r.dataJson) || "{}") as Payload;
  } catch {
    details = {};
  }
  return {
    rowIndex: Number(r._rid) + 1,
    timestamp: str(r.timestamp),
    formType: str(r.formType),
    source: str(r.source),
    submittedAt: str(r.submittedAt),
    name: str(r.name),
    phone: str(r.phone),
    email: str(r.email),
    program: str(r.program),
    planName: str(r.planName),
    planPrice: str(r.planPrice),
    batch: str(r.batch),
    goal: str(r.goal),
    notes: str(r.notes),
    paidStatus: str(r.paidStatus || "UNPAID"),
    age: str(details.age),
    currentWeight: str(details.currentWeight),
    targetWeight: str(details.targetWeight),
    gender: str(details.gender),
    strengthLevel: str(details.strengthLevel),
    preferredSlot: str(details.preferredSlot),
    startDate: str(details.startDate),
    endDate: str(details.endDate),
    numberOfDays: str(details.numberOfDays),
    lapCharges: str(details.lapCharges),
    shakeCharges: str(details.shakeCharges),
    comboPrice: str(details.comboPrice),
  };
}

async function getRegistrations() {
  const list = await rows("SELECT rowid AS _rid, * FROM submissions ORDER BY rowid");
  return { ok: true, registrations: list.map(registrationFromRow) };
}
async function getTrialUsers() {
  const list = await rows("SELECT rowid AS _rid, * FROM trial_users ORDER BY rowid");
  return {
    ok: true,
    data: {
      users: list.map((r) => ({
        rowIndex: Number(r._rid) + 1,
        timestamp: str(r.timestamp),
        name: str(r.name),
        email: str(r.email),
        phone: str(r.phone),
        age: str(r.age),
        interests: str(r.interests),
        submittedAt: str(r.submittedAt),
      })),
    },
  };
}
async function getPaymentUsers() {
  const list = await rows("SELECT rowid AS _rid, * FROM submissions ORDER BY rowid");
  return { ok: true, data: { users: list.map(registrationFromRow) } };
}
async function getPersonalTrainingUsers() {
  const list = await rows("SELECT rowid AS _rid, * FROM personal_training ORDER BY rowid");
  return {
    ok: true,
    data: {
      users: list.map((r) => ({
        rowIndex: Number(r._rid) + 1,
        timestamp: str(r.timestamp),
        submittedAt: str(r.submittedAt),
        name: str(r.name),
        phone: str(r.phone),
        email: str(r.email),
        goal: str(r.goal),
        preferredSlot: str(r.preferredSlot),
        notes: str(r.notes),
        planName: str(r.planName),
        planPrice: str(r.planPrice),
      })),
    },
  };
}
async function deleteUser(sheetName: string, rowIndex: number) {
  const map: Record<string, string> = { "Trial Users": "trial_users", Submissions: "submissions", "Personal Training": "personal_training", "LAP Registrations": "lap_registrations" };
  const table = map[sheetName] || "submissions";
  if (!rowIndex || rowIndex < 2) throw new Error("Invalid row index");
  await run(`DELETE FROM ${q(table)} WHERE rowid = ?`, [rowIndex - 1]);
  return { ok: true, message: "User deleted." };
}
async function updatePaymentStatus(rowIndex: number, paidStatus: string) {
  if (!rowIndex || rowIndex < 2) throw new Error("Invalid row index");
  const normalized = str(paidStatus).toUpperCase() === "PAID" ? "PAID" : "UNPAID";
  await run("UPDATE submissions SET paidStatus = ? WHERE rowid = ?", [normalized, rowIndex - 1]);
  return { ok: true, message: "Payment status updated." };
}
async function initializeLapTabs() {
  const lr = await rows("SELECT COUNT(*) AS c FROM lap_registrations");
  const lp = await rows("SELECT COUNT(*) AS c FROM lap_plans");
  return { ok: true, message: "LAP tabs initialized.", data: { plansSheet: "lap_plans", registrationsSheet: "lap_registrations", plansRows: Number(lp[0]?.c || 0) + 1, registrationsRows: Number(lr[0]?.c || 0) + 1 } };
}


/* ================= PURCHASES ================= */
function computeWorkoutExpiry(startYmd: string, durationValue: number, durationUnit: string): string {
  if (durationUnit === "day") return addDaysYmd(startYmd, durationValue - 1);
  return addDaysYmd(addMonthsClampedYmd(startYmd, durationValue), -1);
}
function computeNutritionExpiryForPkg(startYmd: string, pkg: Payload): string {
  const dv = num(pkg.duration_value);
  const validity = num(pkg.shake_validity);
  if (str(pkg.package_type) === "combo" && dv >= 3 && str(pkg.duration_unit) === "month") {
    return addDaysYmd(addMonthsClampedYmd(startYmd, dv), -1);
  }
  const days = validity > 0 ? validity : Math.max(dv, 1);
  return addDaysYmd(startYmd, days - 1);
}
function pricingSnapshotJson(pkg: Payload): string {
  return JSON.stringify({
    package_id: pkg.package_id,
    package_name: pkg.package_name,
    package_type: pkg.package_type,
    duration_value: num(pkg.duration_value),
    duration_unit: pkg.duration_unit,
    total_shakes: num(pkg.total_shakes),
    shake_validity: num(pkg.shake_validity),
    regular_price: num(pkg.regular_price),
    final_price: num(pkg.final_price),
    workout_amount: num(pkg.workout_amount),
    nutrition_amount: num(pkg.nutrition_amount),
    discount: num(pkg.discount),
    snapshot_at: nowIst(),
  });
}
async function nextCardNumber(): Promise<string> {
  const list = await rows("SELECT card_number FROM nutrition_subscriptions");
  let max = 0;
  for (const r of list) {
    const m = /(\d+)$/.exec(str(r.card_number));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `LU-SHK-${todayIst().slice(0, 4)}-${String(max + 1).padStart(6, "0")}`;
}
async function nextInvoiceNumber(): Promise<string> {
  const list = await rows("SELECT invoice_number FROM invoices");
  let max = 0;
  for (const r of list) {
    const m = /(\d+)$/.exec(str(r.invoice_number));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `LU-INV-${todayIst().slice(0, 4)}-${String(max + 1).padStart(6, "0")}`;
}
async function createInvoiceWithItems(
  memberId: string,
  items: { description: string; category: string; quantity: number; unitPrice: number; discount: number; netAmount: number }[],
  discountAmount: number,
  totalAmount: number
) {
  const invoiceId = await nextId("invoices", "invoice_id", "INV-", 6);
  const invoiceNumber = await nextInvoiceNumber();
  const today = todayIst();
  const subtotal = items.reduce((s, it) => s + num(it.unitPrice) * num(it.quantity || 1), 0);
  const discount = num(discountAmount);
  const total = num(totalAmount);
  await run(
    "INSERT INTO invoices (invoice_id, invoice_number, member_id, invoice_date, due_date, subtotal, discount, late_fee, tax, total_amount, paid_amount, outstanding_amount, invoice_status, receipt_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [invoiceId, invoiceNumber, memberId, today, today, subtotal, discount, 0, 0, total, 0, total, "Pending", ""]
  );
  let itemSeq = 0;
  const existingItems = await rows("SELECT item_id FROM invoice_items");
  for (const r of existingItems) {
    const m = /(\d+)$/.exec(str(r.item_id));
    if (m) itemSeq = Math.max(itemSeq, Number(m[1]));
  }
  for (const it of items) {
    itemSeq += 1;
    const itemId = "ITM-" + String(itemSeq).padStart(6, "0");
    const net = num(it.netAmount) || num(it.unitPrice) * num(it.quantity || 1) - num(it.discount);
    await run(
      "INSERT INTO invoice_items (item_id, invoice_id, item_description, income_category, quantity, unit_price, discount, net_amount) VALUES (?,?,?,?,?,?,?,?)",
      [itemId, invoiceId, it.description, it.category, num(it.quantity || 1), num(it.unitPrice), num(it.discount), net]
    );
  }
  return { invoiceId, invoiceNumber, totalAmount: total };
}
async function createWorkoutMembershipRecord(memberId: string, pkg: Payload, startYmd: string, comboId: string) {
  const id = await nextId("workout_memberships", "membership_id", "LU-WM-", 6);
  const expiry = computeWorkoutExpiry(startYmd, num(pkg.duration_value) || 1, str(pkg.duration_unit));
  const originalFee = num(pkg.regular_price || pkg.final_price);
  const finalFee = num(pkg.final_price);
  const discount = num(pkg.discount) || Math.max(originalFee - finalFee, 0);
  await run(
    "INSERT INTO workout_memberships (membership_id, member_id, package_id, combo_id, start_date, expiry_date, original_fee, discount, final_fee, payment_status, membership_status, pricing_snapshot, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [id, memberId, str(pkg.package_id), comboId || "", startYmd, expiry, originalFee, discount, finalFee, "Pending", "Pending Payment", pricingSnapshotJson(pkg), nowIst()]
  );
  return { membershipId: id, startDate: startYmd, expiryDate: expiry, finalFee };
}
async function createNutritionSubscriptionRecord(memberId: string, pkg: Payload, startYmd: string, comboId: string) {
  const id = await nextId("nutrition_subscriptions", "subscription_id", "LU-NS-", 6);
  const card = await nextCardNumber();
  const expiry = computeNutritionExpiryForPkg(startYmd, pkg);
  const total = num(pkg.total_shakes);
  const amount = num(pkg.nutrition_amount) > 0 ? num(pkg.nutrition_amount) : num(pkg.final_price);
  await run(
    "INSERT INTO nutrition_subscriptions (subscription_id, member_id, package_id, combo_id, card_number, subscription_mode, start_date, expiry_date, total_shakes, consumed_shakes, remaining_shakes, amount, payment_status, subscription_status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [id, memberId, str(pkg.package_id), comboId || "", card, "DIGITAL", startYmd, expiry, total, 0, total, amount, "Pending", "Pending Payment", nowIst()]
  );
  return { subscriptionId: id, cardNumber: card, startDate: startYmd, expiryDate: expiry, totalShakes: total, amount };
}

async function createWorkoutPurchase(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const pkg = await getPackageById(str(payload.packageId ?? payload.package_id));
  if (!pkg) return { ok: false, message: "Package not found." };
  if (["combo", "nutrition"].includes(str(pkg.package_type))) return { ok: false, message: "Selected package is not a workout membership." };
  const member = await upsertMember((payload.member as Payload) || payload);
  const startYmd = str(payload.startDate || todayIst());
  const membership = await createWorkoutMembershipRecord(member.memberId, pkg, startYmd, "");
  const invoice = await createInvoiceWithItems(
    member.memberId,
    [{ description: str(pkg.package_name), category: "Workout", quantity: 1, unitPrice: num(pkg.regular_price || pkg.final_price), discount: num(pkg.discount), netAmount: num(pkg.final_price) }],
    num(pkg.discount),
    num(pkg.final_price)
  );
  const result = { memberId: member.memberId, membershipId: membership.membershipId, startDate: membership.startDate, expiryDate: membership.expiryDate, amount: membership.finalFee, invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber };
  await saveIdempotent(idemKey, result);
  return { ok: true, ...result };
}
async function createNutritionPurchase(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const pkg = await getPackageById(str(payload.packageId ?? payload.package_id));
  if (!pkg) return { ok: false, message: "Package not found." };
  if (str(pkg.package_type) !== "nutrition") return { ok: false, message: "Selected package is not a nutrition package." };
  const member = await upsertMember((payload.member as Payload) || payload);
  const startYmd = str(payload.startDate || todayIst());
  const sub = await createNutritionSubscriptionRecord(member.memberId, pkg, startYmd, "");
  const invoice = await createInvoiceWithItems(
    member.memberId,
    [{ description: str(pkg.package_name), category: "Nutrition", quantity: 1, unitPrice: num(pkg.regular_price || pkg.final_price), discount: num(pkg.discount), netAmount: num(pkg.final_price) }],
    num(pkg.discount),
    num(pkg.final_price)
  );
  const result = { memberId: member.memberId, subscriptionId: sub.subscriptionId, cardNumber: sub.cardNumber, startDate: sub.startDate, expiryDate: sub.expiryDate, totalShakes: sub.totalShakes, amount: sub.amount, invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber };
  await saveIdempotent(idemKey, result);
  return { ok: true, ...result };
}
async function createComboPurchase(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const pkg = await getPackageById(str(payload.packageId ?? payload.package_id));
  if (!pkg) return { ok: false, message: "Package not found." };
  if (str(pkg.package_type) !== "combo") return { ok: false, message: "Selected package is not a combo package." };
  const member = await upsertMember((payload.member as Payload) || payload);
  const startYmd = str(payload.startDate || todayIst());
  const comboId = await nextId("combo_subscriptions", "combo_id", "LU-CMB-", 6);

  const workoutPkg: Payload = {
    package_id: str(pkg.package_id) + "-WORKOUT",
    package_name: str(pkg.package_name) + " (Workout)",
    package_type: "combo_workout",
    duration_value: num(pkg.duration_value),
    duration_unit: str(pkg.duration_unit),
    total_shakes: 0,
    shake_validity: 0,
    regular_price: num(pkg.workout_amount) + num(pkg.discount),
    final_price: num(pkg.workout_amount),
    workout_amount: num(pkg.workout_amount),
    nutrition_amount: 0,
    discount: num(pkg.discount),
  };
  const nutritionPkg: Payload = {
    package_id: str(pkg.package_id) + "-SHAKE",
    package_name: str(pkg.package_name) + " (Shakes)",
    package_type: "combo_nutrition",
    duration_value: num(pkg.duration_value),
    duration_unit: str(pkg.duration_unit),
    total_shakes: num(pkg.total_shakes),
    shake_validity: num(pkg.shake_validity),
    regular_price: num(pkg.nutrition_amount),
    final_price: num(pkg.nutrition_amount),
    workout_amount: 0,
    nutrition_amount: num(pkg.nutrition_amount),
    discount: 0,
  };

  const membership = await createWorkoutMembershipRecord(member.memberId, workoutPkg, startYmd, comboId);
  const sub = await createNutritionSubscriptionRecord(member.memberId, nutritionPkg, startYmd, comboId);

  await run(
    "INSERT INTO combo_subscriptions (combo_id, member_id, package_id, workout_membership_id, nutrition_subscription_id, regular_workout_amount, workout_discount, final_workout_amount, nutrition_amount, final_combo_amount, payment_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    [comboId, member.memberId, str(pkg.package_id), membership.membershipId, sub.subscriptionId, num(pkg.workout_amount) + num(pkg.discount), num(pkg.discount), num(pkg.workout_amount), num(pkg.nutrition_amount), num(pkg.final_price), "", nowIst()]
  );

  const invoice = await createInvoiceWithItems(
    member.memberId,
    [
      { description: str(pkg.package_name) + " - Workout", category: "Workout", quantity: 1, unitPrice: num(pkg.workout_amount) + num(pkg.discount), discount: num(pkg.discount), netAmount: num(pkg.workout_amount) },
      { description: str(pkg.package_name) + " - Nutrition", category: "Nutrition", quantity: 1, unitPrice: num(pkg.nutrition_amount), discount: 0, netAmount: num(pkg.nutrition_amount) },
    ],
    num(pkg.discount),
    num(pkg.final_price)
  );

  const result = { memberId: member.memberId, comboId, membershipId: membership.membershipId, subscriptionId: sub.subscriptionId, cardNumber: sub.cardNumber, startDate: startYmd, workoutExpiryDate: membership.expiryDate, nutritionExpiryDate: sub.expiryDate, totalShakes: sub.totalShakes, comboAmount: num(pkg.final_price), invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber };
  await saveIdempotent(idemKey, result);
  return { ok: true, ...result };
}

/* ================= SHAKE SYSTEM ================= */
async function getSubscriptionById(subscriptionId: string) {
  const list = await rows("SELECT * FROM nutrition_subscriptions WHERE subscription_id = ? LIMIT 1", [subscriptionId]);
  return list[0] || null;
}
function subscriptionRedeemable(sub: Record<string, unknown> | null, todayYmd: string): { ok: boolean; message: string } {
  if (!sub) return { ok: false, message: "Subscription not found." };
  if (str(sub.payment_status) !== "Paid") return { ok: false, message: "Subscription is not paid." };
  if (!["Active", "Low Balance"].includes(str(sub.subscription_status))) return { ok: false, message: "Subscription is not active." };
  if (str(sub.expiry_date) < todayYmd) return { ok: false, message: "Subscription has expired." };
  if (num(sub.remaining_shakes) <= 0) return { ok: false, message: "No shakes remaining." };
  return { ok: true, message: "" };
}
async function createShakeRequest(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const qty = Math.max(1, num(payload.quantity || 1));
  const sub = await getSubscriptionById(str(payload.subscriptionId ?? payload.subscription_id));
  const valid = subscriptionRedeemable(sub, todayIst());
  if (!valid.ok) return { ok: false, message: valid.message };
  if (num(sub?.remaining_shakes) < qty) return { ok: false, message: "Insufficient shake balance." };
  if (payload.memberId && str(payload.memberId) !== str(sub?.member_id)) return { ok: false, message: "Subscription does not belong to member." };
  const pending = await rows("SELECT request_id FROM shake_requests WHERE subscription_id = ? AND request_status = 'PENDING' LIMIT 1", [str(sub?.subscription_id)]);
  if (pending.length) return { ok: false, message: "A pending shake request already exists for this subscription." };
  const requestId = await nextId("shake_requests", "request_id", "LU-SRQ-", 6);
  await run(
    "INSERT INTO shake_requests (request_id, member_id, subscription_id, requested_quantity, requested_at, request_status, request_source, approved_by, approved_at, rejection_reason, rejected_at, transaction_id, idempotency_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [requestId, str(sub?.member_id), str(sub?.subscription_id), qty, nowIst(), "PENDING", str(payload.source || "MEMBER"), "", "", "", "", "", idemKey]
  );
  const result = { requestId, subscriptionId: str(sub?.subscription_id), quantity: qty, status: "PENDING" };
  await saveIdempotent(idemKey, result);
  return { ok: true, message: "Shake request submitted. Awaiting approval.", ...result };
}
async function cancelShakeRequest(requestId: string, memberId?: string) {
  const list = await rows("SELECT * FROM shake_requests WHERE request_id = ? LIMIT 1", [str(requestId)]);
  if (!list.length) return { ok: false, message: "Request not found." };
  if (memberId && str(list[0].member_id) !== str(memberId)) return { ok: false, message: "Not authorized." };
  if (str(list[0].request_status) !== "PENDING") return { ok: false, message: "Only pending requests can be cancelled." };
  await run("UPDATE shake_requests SET request_status = 'CANCELLED' WHERE request_id = ?", [str(requestId)]);
  return { ok: true, message: "Request cancelled." };
}
async function approveShakeRequest(requestId: string, approvedBy: string) {
  const list = await rows("SELECT * FROM shake_requests WHERE request_id = ? LIMIT 1", [str(requestId)]);
  if (!list.length) return { ok: false, message: "Request not found." };
  const req = list[0];
  if (str(req.request_status) !== "PENDING") return { ok: false, message: "Request is no longer pending." };
  const qty = Math.max(1, num(req.requested_quantity || 1));
  const sub = await getSubscriptionById(str(req.subscription_id));
  const valid = subscriptionRedeemable(sub, todayIst());
  if (!valid.ok) return { ok: false, message: valid.message };
  if (num(sub?.remaining_shakes) < qty) return { ok: false, message: "Insufficient shake balance." };
  const priorBalance = num(sub?.remaining_shakes);
  const newBalance = priorBalance - qty;
  const newConsumed = num(sub?.consumed_shakes) + qty;
  const newStatus = newBalance <= 0 ? "Exhausted" : newBalance <= 2 ? "Low Balance" : "Active";
  await run("UPDATE nutrition_subscriptions SET consumed_shakes = ?, remaining_shakes = ?, subscription_status = ? WHERE subscription_id = ?", [newConsumed, newBalance, newStatus, str(sub?.subscription_id)]);
  const txId = await nextId("shake_transactions", "transaction_id", "LU-TXN-", 7);
  const now = nowIst();
  await run(
    "INSERT INTO shake_transactions (transaction_id, request_id, member_id, subscription_id, transaction_type, quantity, previous_balance, updated_balance, transaction_date, transaction_time, approved_by, reversal_reference, reversal_reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [txId, str(requestId), str(sub?.member_id), str(sub?.subscription_id), "REDEEM", qty, priorBalance, newBalance, now.slice(0, 10), now.slice(11), approvedBy || "admin", "", ""]
  );
  await run("UPDATE shake_requests SET request_status = 'APPROVED', approved_by = ?, approved_at = ?, transaction_id = ? WHERE request_id = ?", [approvedBy || "admin", nowIst(), txId, str(requestId)]);
  await appendAudit(approvedBy || "admin", "staff", "APPROVE_SHAKE", "Shake_Request", str(requestId), String(priorBalance), String(newBalance), "Approved shake redemption");
  return { ok: true, message: "Shake approved and deducted.", transactionId: txId, previousBalance: priorBalance, updatedBalance: newBalance, subscriptionStatus: newStatus };
}
async function rejectShakeRequest(requestId: string, reason: string, rejectedBy: string) {
  const list = await rows("SELECT * FROM shake_requests WHERE request_id = ? LIMIT 1", [str(requestId)]);
  if (!list.length) return { ok: false, message: "Request not found." };
  if (str(list[0].request_status) !== "PENDING") return { ok: false, message: "Request is not pending." };
  if (!str(reason).trim()) return { ok: false, message: "Rejection reason is required." };
  await run("UPDATE shake_requests SET request_status = 'REJECTED', rejection_reason = ?, rejected_at = ?, approved_by = ? WHERE request_id = ?", [str(reason), nowIst(), rejectedBy || "admin", str(requestId)]);
  return { ok: true, message: "Request rejected." };
}
async function listShakeRequests(status?: string) {
  const all = await rows("SELECT * FROM shake_requests");
  const wanted = str(status || "PENDING").toUpperCase();
  const members = await rows("SELECT member_id, full_name FROM members");
  const memberName: Record<string, string> = {};
  for (const m of members) memberName[str(m.member_id)] = str(m.full_name);
  const out = [];
  for (const obj of all) {
    if (status && str(obj.request_status).toUpperCase() !== wanted) continue;
    const sub = await getSubscriptionById(str(obj.subscription_id));
    out.push({
      ...obj,
      member_name: memberName[str(obj.member_id)] || "",
      card_number: sub ? str(sub.card_number) : "",
      package_id: sub ? str(sub.package_id) : "",
      remaining_shakes: sub ? str(sub.remaining_shakes) : "",
      expiry_date: sub ? str(sub.expiry_date) : "",
    });
  }
  return { ok: true, requests: out };
}
async function redeemShakeDirect(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const qty = Math.max(1, num(payload.quantity || 1));
  const sub = await getSubscriptionById(str(payload.subscriptionId ?? payload.subscription_id));
  if (!sub) return { ok: false, message: "Subscription not found." };
  if (payload.memberId && str(payload.memberId) !== str(sub.member_id)) return { ok: false, message: "Subscription does not belong to member." };
  if (qty > 1 && !payload.confirmMultiple) return { ok: false, message: "Multiple shakes on the same day require explicit staff confirmation." };
  const created = await createShakeRequest({ subscriptionId: sub.subscription_id, memberId: sub.member_id, quantity: qty, source: "STAFF", idempotencyKey: "" });
  if (!created.ok) return created;
  const createdRequestId = (created as { requestId?: string }).requestId;
  if (!createdRequestId) return { ok: false, message: "Failed to create shake request." };
  const approved = await approveShakeRequest(createdRequestId, str(payload.servedBy || payload.staffId || "admin"));
  if (!approved.ok) return approved;
  await saveIdempotent(idemKey, approved);
  return approved;
}
async function reverseShakeTransaction(transactionId: string, reason: string, adminId: string) {
  if (!str(reason).trim()) return { ok: false, message: "Reversal reason is required." };
  const list = await rows("SELECT * FROM shake_transactions WHERE transaction_id = ? LIMIT 1", [str(transactionId)]);
  if (!list.length) return { ok: false, message: "Transaction not found." };
  const tx = list[0];
  if (str(tx.transaction_type) !== "REDEEM") return { ok: false, message: "Only redemption transactions can be reversed." };
  if (str(tx.reversal_reference)) return { ok: false, message: "Transaction already reversed." };
  const qty = num(tx.quantity || 1);
  const sub = await getSubscriptionById(str(tx.subscription_id));
  if (!sub) return { ok: false, message: "Subscription not found." };
  const priorBalance = num(sub.remaining_shakes);
  const newBalance = priorBalance + qty;
  const newConsumed = Math.max(0, num(sub.consumed_shakes) - qty);
  const newStatus = newBalance <= 0 ? "Exhausted" : newBalance <= 2 ? "Low Balance" : "Active";
  await run("UPDATE nutrition_subscriptions SET consumed_shakes = ?, remaining_shakes = ?, subscription_status = ? WHERE subscription_id = ?", [newConsumed, newBalance, newStatus, str(sub.subscription_id)]);
  const reversalTxId = await nextId("shake_transactions", "transaction_id", "LU-TXN-", 7);
  const now = nowIst();
  await run(
    "INSERT INTO shake_transactions (transaction_id, request_id, member_id, subscription_id, transaction_type, quantity, previous_balance, updated_balance, transaction_date, transaction_time, approved_by, reversal_reference, reversal_reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [reversalTxId, str(tx.request_id), str(tx.member_id), str(tx.subscription_id), "REVERSAL", qty, priorBalance, newBalance, now.slice(0, 10), now.slice(11), adminId || "admin", str(transactionId), str(reason)]
  );
  await run("UPDATE shake_transactions SET reversal_reference = ?, reversal_reason = ? WHERE transaction_id = ?", [reversalTxId, str(reason), str(transactionId)]);
  await appendAudit(adminId || "admin", "admin", "REVERSE_SHAKE", "Shake_Transaction", str(transactionId), String(priorBalance), String(newBalance), str(reason));
  return { ok: true, message: "Transaction reversed.", reversalTransactionId: reversalTxId, updatedBalance: newBalance };
}
async function getSubscriptionCard(subscriptionId: string) {
  const sub = await getSubscriptionById(subscriptionId);
  if (!sub) return { ok: false, message: "Subscription not found." };
  const members = await rows("SELECT member_id, full_name FROM members WHERE member_id = ? LIMIT 1", [str(sub.member_id)]);
  const member = members[0] || {};
  const history = await rows("SELECT * FROM shake_transactions WHERE subscription_id = ? ORDER BY rowid", [str(subscriptionId)]);
  return {
    ok: true,
    card: {
      cardNumber: str(sub.card_number),
      memberName: str(member.full_name),
      memberId: str(sub.member_id),
      packageId: str(sub.package_id),
      purchaseDate: str(sub.created_at),
      startDate: str(sub.start_date),
      expiryDate: str(sub.expiry_date),
      totalShakes: num(sub.total_shakes),
      consumedShakes: num(sub.consumed_shakes),
      remainingShakes: num(sub.remaining_shakes),
      status: str(sub.subscription_status),
      paymentStatus: str(sub.payment_status),
    },
    history,
  };
}

/* ================= POLICIES ================= */
async function publishPolicy(policyType: string, content: unknown, publishedBy: string) {
  if (!policyType) return { ok: false, message: "Policy type is required." };
  const list = await rows("SELECT version_id, version, active FROM policy_versions WHERE policy_type = ?", [str(policyType)]);
  let maxVersion = 0;
  for (const r of list) {
    maxVersion = Math.max(maxVersion, num(r.version));
    if (str(r.active) === "true") {
      await run("UPDATE policy_versions SET active = 'false' WHERE version_id = ?", [str(r.version_id)]);
    }
  }
  const version = maxVersion + 1;
  const versionId = await nextId("policy_versions", "version_id", "POL-", 6);
  const contentJson = typeof content === "string" ? content : JSON.stringify(content);
  await run("INSERT INTO policy_versions (version_id, policy_type, version, content_json, published_at, published_by, active) VALUES (?,?,?,?,?,?,?)", [
    versionId,
    str(policyType),
    version,
    contentJson,
    nowIst(),
    str(publishedBy || "admin"),
    "true",
  ]);
  await appendAudit(publishedBy || "admin", "admin", "PUBLISH_POLICY", "Policy", str(policyType), String(maxVersion), String(version), "");
  return { ok: true, version, versionId };
}
async function getPublishedPolicy(policyType: string) {
  const list = await rows("SELECT * FROM policy_versions WHERE policy_type = ? AND active = 'true' ORDER BY version DESC LIMIT 1", [str(policyType)]);
  if (!list.length) return { ok: false, message: "No published policy found." };
  const p = list[0];
  return { ok: true, policy: { version_id: p.version_id, policy_type: p.policy_type, version: p.version, content_json: p.content_json, published_at: p.published_at, published_by: p.published_by, active: p.active } };
}
async function policyVersionHistory(policyType?: string) {
  const list = policyType ? await rows("SELECT * FROM policy_versions WHERE policy_type = ?", [str(policyType)]) : await rows("SELECT * FROM policy_versions");
  return { ok: true, history: list };
}
async function acceptPolicy(payload: Payload) {
  if (!payload.memberId || !payload.policyType) return { ok: false, message: "Member and policy type are required." };
  let version: unknown = payload.policyVersion;
  if (!version) {
    const pub = await getPublishedPolicy(str(payload.policyType));
    version = pub.ok ? (pub.policy as Payload).version : 1;
  }
  const id = await nextId("policy_acceptance", "acceptance_id", "ACC-", 7);
  await run("INSERT INTO policy_acceptance (acceptance_id, member_id, policy_type, policy_version, accepted_at) VALUES (?,?,?,?,?)", [id, str(payload.memberId), str(payload.policyType), str(version), nowIst()]);
  return { ok: true, acceptanceId: id, policyVersion: version };
}

/* ================= NOTIFICATIONS / UNSUBSCRIBE ================= */
async function queueNotification(payload: Payload) {
  const testMode = (await getSetting("notification_test_mode")) !== "false";
  const idemKey = str(payload.idempotencyKey);
  if (idemKey) {
    const existing = await rows("SELECT queue_id FROM email_queue WHERE idempotency_key = ? LIMIT 1", [idemKey]);
    if (existing.length) return { ok: true, duplicate: true };
  }
  const queueId = await nextId("email_queue", "queue_id", "QUE-", 7);
  const status = testMode ? "TEST_SUPPRESSED" : "QUEUED";
  await run(
    "INSERT INTO email_queue (queue_id, member_id, recipient_email, template_id, related_entity_id, payload, scheduled_at, status, retry_count, idempotency_key) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [queueId, str(payload.memberId), normEmail(payload.recipientEmail), str(payload.templateName), str(payload.relatedEntityId), JSON.stringify(payload.payload || {}), nowIst(), status, 0, idemKey]
  );
  return { ok: true, queueId, status };
}
async function listEmailQueue() {
  const q = await rows("SELECT * FROM email_queue");
  return { ok: true, queue: q };
}
async function unsubscribeEmail(email: string, source: string) {
  const norm = normEmail(email);
  if (!norm) return { ok: false, message: "Email is required." };
  const existing = await rows("SELECT rowid AS rid FROM email_unsubscribes WHERE email = ? LIMIT 1", [norm]);
  if (existing.length) {
    await run("UPDATE email_unsubscribes SET source = ?, unsubscribed_at = ? WHERE rowid = ?", [str(source || "link"), nowIst(), Number(existing[0].rid)]);
  } else {
    await run("INSERT INTO email_unsubscribes (email, source, unsubscribed_at) VALUES (?,?,?)", [norm, str(source || "link"), nowIst()]);
  }
  return { ok: true, message: "Unsubscribed." };
}

/* ================= REPORTS / MISC ================= */
async function listMembers() {
  const m = await rows("SELECT * FROM members");
  return { ok: true, members: m };
}
async function getAuditLogs() {
  const a = await rows("SELECT * FROM audit_logs");
  return { ok: true, logs: a };
}
async function computeLateFee(dueDate: string, asOfDate?: string) {
  const due = parseYmd(dueDate);
  const asOf = parseYmd(asOfDate || todayIst());
  const days = Math.floor((asOf - due) / 86400000);
  const grace = await getSettingNumber("late_fee_grace_days", 5);
  const fee6to10 = await getSettingNumber("late_fee_day6_to_10", 200);
  const fee11plus = await getSettingNumber("late_fee_day11_plus", 500);
  let fee = 0;
  if (days > grace + 5) fee = fee11plus;
  else if (days > grace) fee = fee6to10;
  return { ok: true, daysOverdue: Math.max(days, 0), lateFee: fee };
}
async function getDashboardSummary(asOfDate?: string) {
  const today = asOfDate || todayIst();
  const wm = await rows("SELECT * FROM workout_memberships");
  const ns = await rows("SELECT * FROM nutrition_subscriptions");
  const tx = await rows("SELECT * FROM shake_transactions");
  const activeWm = wm.filter((m) => ["Active", "Expiring Soon"].includes(str(m.membership_status)));
  const activeNs = ns.filter((s) => ["Active", "Low Balance"].includes(str(s.subscription_status)));
  let totalShakesSold = 0;
  let totalConsumed = 0;
  let totalRemaining = 0;
  for (const s of ns) {
    totalShakesSold += num(s.total_shakes);
    totalConsumed += num(s.consumed_shakes);
    totalRemaining += num(s.remaining_shakes);
  }
  let servedToday = 0;
  for (const x of tx) {
    if (str(x.transaction_type) === "REDEEM" && str(x.transaction_date) === today) servedToday += num(x.quantity);
  }
  let workoutRevenue = 0;
  let nutritionRevenue = 0;
  for (const m of wm) if (str(m.payment_status) === "Paid") workoutRevenue += num(m.final_fee);
  for (const s of ns) if (str(s.payment_status) === "Paid") nutritionRevenue += num(s.amount);
  const expiringWorkout = activeWm.filter((m) => str(m.expiry_date) >= today && str(m.expiry_date) <= addDaysYmd(today, 7)).length;
  const expiringNutrition = activeNs.filter((s) => str(s.expiry_date) >= today && str(s.expiry_date) <= addDaysYmd(today, 7)).length;
  const unique: Record<string, boolean> = {};
  for (const m of activeWm) unique[str(m.member_id)] = true;
  for (const s of activeNs) unique[str(s.member_id)] = true;
  return {
    ok: true,
    asOf: today,
    totalActiveMembers: Object.keys(unique).length,
    activeWorkoutMemberships: activeWm.length,
    activeShakeSubscriptions: activeNs.length,
    totalShakesSold,
    totalShakesConsumed: totalConsumed,
    totalRemainingShakes: totalRemaining,
    shakesServedToday: servedToday,
    expiringWorkoutMemberships: expiringWorkout,
    expiringShakeSubscriptions: expiringNutrition,
    workoutRevenue,
    nutritionRevenue,
    totalRevenue: workoutRevenue + nutritionRevenue,
  };
}
async function getReports(type?: string) {
  const map: Record<string, string> = { nutrition: "nutrition_subscriptions", workout: "workout_memberships", combo: "combo_subscriptions" };
  const table = map[str(type)] || "payments";
  const list = await rows(`SELECT * FROM ${q(table)}`);
  return { ok: true, type: str(type) || "payments", rows: list };
}

async function activateWorkoutMembership(membershipId: string) {
  const list = await rows("SELECT start_date FROM workout_memberships WHERE membership_id = ? LIMIT 1", [membershipId]);
  if (!list.length) return;
  const status = str(list[0].start_date) > todayIst() ? "Scheduled" : "Active";
  await run("UPDATE workout_memberships SET payment_status = 'Paid', membership_status = ? WHERE membership_id = ?", [status, membershipId]);
}
async function activateNutritionSubscription(subscriptionId: string) {
  const list = await rows("SELECT start_date FROM nutrition_subscriptions WHERE subscription_id = ? LIMIT 1", [subscriptionId]);
  if (!list.length) return;
  const status = str(list[0].start_date) > todayIst() ? "Scheduled" : "Active";
  await run("UPDATE nutrition_subscriptions SET payment_status = 'Paid', subscription_status = ? WHERE subscription_id = ?", [status, subscriptionId]);
}
async function activateCombo(comboId: string) {
  const list = await rows("SELECT * FROM combo_subscriptions WHERE combo_id = ? LIMIT 1", [comboId]);
  if (!list.length) return;
  await activateWorkoutMembership(str(list[0].workout_membership_id));
  await activateNutritionSubscription(str(list[0].nutrition_subscription_id));
}
async function recordPayment(payload: Payload) {
  const idemKey = str(payload.idempotencyKey ?? payload.idempotency_key);
  const existing = await findIdempotent(idemKey);
  if (existing) return { ...existing, ok: true, duplicate: true };
  const amountPaid = num(payload.amountPaid ?? payload.amount);
  if (amountPaid <= 0) return { ok: false, message: "Payment amount must be greater than zero." };
  const paymentId = await nextId("payments", "payment_id", "LU-PAY-", 7);
  const today = todayIst();
  const method = str(payload.paymentMethod ?? payload.payment_method ?? "Cash");
  const invoiceId = str(payload.invoiceId);
  let invoice: Record<string, unknown> | null = null;
  if (invoiceId) {
    const invList = await rows("SELECT * FROM invoices WHERE invoice_id = ? LIMIT 1", [invoiceId]);
    invoice = invList[0] || null;
  }
  const amountDue = invoice ? num(invoice.total_amount) : amountPaid;
  const paidSoFar = invoice ? num(invoice.paid_amount) : 0;
  const newPaid = paidSoFar + amountPaid;
  const outstanding = Math.max(0, amountDue - newPaid);
  const payStatus = outstanding <= 0 ? "Paid" : newPaid > 0 ? "Partially Paid" : "Pending";
  await run(
    "INSERT INTO payments (payment_id, member_id, invoice_id, purchase_type, purchase_reference, amount_due, amount_paid, payment_method, payment_reference, payment_date, payment_status, recorded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [paymentId, str(payload.memberId || (invoice ? invoice.member_id : "")), invoiceId, str(payload.purchaseType), str(payload.purchaseReference), amountDue, amountPaid, method, str(payload.paymentReference), today, payStatus, str(payload.recordedBy || "admin"), nowIst()]
  );
  if (invoice) {
    await run("UPDATE invoices SET paid_amount = ?, outstanding_amount = ?, invoice_status = ? WHERE invoice_id = ?", [newPaid, outstanding, payStatus, invoiceId]);
  }
  if (payStatus === "Paid") {
    const pType = str(payload.purchaseType).toLowerCase();
    const pRef = str(payload.purchaseReference);
    if (pType === "workout" && pRef) await activateWorkoutMembership(pRef);
    if (pType === "nutrition" && pRef) await activateNutritionSubscription(pRef);
    if (pType === "combo" && pRef) await activateCombo(pRef);
  }
  await appendAudit(str(payload.recordedBy || "admin"), "staff", "RECORD_PAYMENT", "Payment", paymentId, String(paidSoFar), String(newPaid), method);
  const result = { paymentId, invoiceId, amountPaid, paymentStatus: payStatus, outstanding };
  await saveIdempotent(idemKey, result);
  return { ok: true, message: "Payment recorded.", ...result };
}

async function getMemberDashboard(memberId: string) {
  const m = await rows("SELECT * FROM members WHERE member_id = ? LIMIT 1", [str(memberId)]);
  if (!m.length) return { ok: false, message: "Member not found." };
  const wm = await rows("SELECT * FROM workout_memberships WHERE member_id = ?", [str(memberId)]);
  const ns = await rows("SELECT * FROM nutrition_subscriptions WHERE member_id = ?", [str(memberId)]);
  const cs = await rows("SELECT * FROM combo_subscriptions WHERE member_id = ?", [str(memberId)]);
  const pay = await rows("SELECT * FROM payments WHERE member_id = ?", [str(memberId)]);
  return { ok: true, member: m[0], workoutMemberships: wm, nutritionSubscriptions: ns, combos: cs, payments: pay };
}


function getInvoiceRow(invoiceId: string) { return getInvoiceImpl(invoiceId); }
async function getInvoiceImpl(invoiceId: string) {
  const inv = await rows("SELECT * FROM invoices WHERE invoice_id = ? LIMIT 1", [str(invoiceId)]);
  if (!inv.length) return { ok: false, message: "Invoice not found." };
  const items = await rows("SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid", [str(invoiceId)]);
  const member = await rows("SELECT * FROM members WHERE member_id = ? LIMIT 1", [str(inv[0].member_id)]);
  return { ok: true, invoice: inv[0], items, member: member[0] || {} };
}

async function saveMemberPhoto(payload: Payload) {
  await ensureSchema();
  const memberId = str(payload.memberId);
  const base64 = str(payload.base64);
  if (!memberId || !base64) return { ok: false, message: "Member and photo are required." };
  const filename = str(payload.filename || "photo.jpg");
  const contentType = str(payload.contentType || "image/jpeg");
  const existing = await rows("SELECT member_id FROM member_photos WHERE member_id = ? LIMIT 1", [memberId]);
  if (existing.length) {
    await run("UPDATE member_photos SET filename = ?, content_type = ?, photo_base64 = ?, updated_at = ? WHERE member_id = ?", [filename, contentType, base64, nowIst(), memberId]);
  } else {
    await run("INSERT INTO member_photos (member_id, filename, content_type, photo_base64, updated_at) VALUES (?,?,?,?,?)", [memberId, filename, contentType, base64, nowIst()]);
  }
  return { ok: true, message: "Photo saved." };
}
async function getMemberPhoto(memberId: string) {
  await ensureSchema();
  const list = await rows("SELECT * FROM member_photos WHERE member_id = ? LIMIT 1", [str(memberId)]);
  if (!list.length) return { ok: false, message: "No photo found." };
  return { ok: true, photo: { filename: str(list[0].filename), contentType: str(list[0].content_type), base64: str(list[0].photo_base64) } };
}
async function updateAdmission(payload: Payload) {
  const admissionId = str(payload.admissionId);
  if (!admissionId) return { ok: false, message: "Admission ID is required." };
  const existing = await rows("SELECT * FROM admissions WHERE admission_id = ? LIMIT 1", [admissionId]);
  if (!existing.length) return { ok: false, message: "Admission not found." };
  const old = existing[0];
  const memberId = str(old.member_id);
  const fullName = str(payload.fullName ?? old.full_name);
  const mobile = str(payload.mobile ?? old.mobile);
  const email = str(payload.email ?? old.email);
  const dob = str(payload.dob ?? old.dob);
  const gender = str(payload.gender ?? old.gender);
  const address = str(payload.address ?? old.address);
  const fitnessGoal = str(payload.fitnessGoal ?? old.fitness_goal);
  const joiningDate = str(payload.joiningDate ?? old.joining_date);
  const emName = str(payload.emergencyContactName ?? old.emergency_contact_name);
  const emPhone = str(payload.emergencyContactPhone ?? old.emergency_contact_phone);
  const emRel = str(payload.emergencyContactRelation ?? old.emergency_contact_relation);
  const healthInfo = str(payload.healthInfo ?? old.health_info);
  const liability = str(payload.liabilityAccepted ?? old.liability_accepted);
  const acceptedAt = str(payload.liabilityAcceptedAt ?? old.liability_accepted_at);
  const batch = str(payload.batch ?? old.batch);
  await run("UPDATE admissions SET full_name=?, mobile=?, email=?, dob=?, gender=?, address=?, fitness_goal=?, joining_date=?, emergency_contact_name=?, emergency_contact_phone=?, emergency_contact_relation=?, health_info=?, liability_accepted=?, liability_accepted_at=?, batch=? WHERE admission_id=?", [fullName, mobile, email, dob, gender, address, fitnessGoal, joiningDate, emName, emPhone, emRel, healthInfo, liability, acceptedAt, batch, admissionId]);
  await run("UPDATE members SET full_name=?, mobile=?, email=?, fitness_goal=?, joining_date=?, batch=?, updated_at=? WHERE member_id=?", [fullName, mobile, email, fitnessGoal, joiningDate, batch, nowIst(), memberId]);
  await appendAudit("admin", "admin", "UPDATE_ADMISSION", "Admission", admissionId, "", "updated", "");
  return { ok: true, message: "Admission updated." };
}
async function deleteAdmission(payload: Payload) {
  const admissionId = str(payload.admissionId);
  if (!admissionId) return { ok: false, message: "Admission ID is required." };
  const existing = await rows("SELECT member_id FROM admissions WHERE admission_id = ? LIMIT 1", [admissionId]);
  if (!existing.length) return { ok: false, message: "Admission not found." };
  const memberId = str(existing[0].member_id);
  await run("DELETE FROM admissions WHERE admission_id = ?", [admissionId]);
  await run("DELETE FROM member_photos WHERE member_id = ?", [memberId]);
  const counts = ["member_subscriptions", "workout_memberships", "nutrition_subscriptions", "combo_subscriptions"];
  let hasRefs = false;
  for (const t of counts) { const r = await rows(`SELECT COUNT(*) AS c FROM ${q(t)} WHERE member_id = ?`, [memberId]); if (Number(r[0]?.c || 0) > 0) { hasRefs = true; break; } }
  if (!hasRefs) { const more = await rows("SELECT COUNT(*) AS c FROM admissions WHERE member_id = ?", [memberId]); if (Number(more[0]?.c || 0) === 0) await run("DELETE FROM members WHERE member_id = ?", [memberId]); }
  await appendAudit("admin", "admin", "DELETE_ADMISSION", "Admission", admissionId, "", "deleted", "");
  return { ok: true, message: "Admission deleted." };
}


/* ================= ATTENDANCE ================= */
function isSundayYmd(ymd: string): boolean {
  return new Date(parseYmd(ymd)).getUTCDay() === 0;
}

async function computeAttendanceData(payload: Payload) {
  const date = str(payload.date || todayIst());
  const batchFilter = str(payload.batch || "").trim();
  const includeInactive = payload.includeInactive === true || str(payload.includeInactive).toLowerCase() === "true";
  await refreshSubscriptionStatuses();
  const members = await rows("SELECT * FROM members");
  const subs = await rows("SELECT * FROM member_subscriptions");
  const admissions = await rows("SELECT * FROM admissions");
  const attendance = await rows("SELECT * FROM member_attendance WHERE attendance_date = ?", [date]);
  const holidays = await rows("SELECT * FROM attendance_holidays");
  const dayHolidays = holidays.filter((h) => str(h.holiday_date) === date);
  const sunday = isSundayYmd(date);
  const allDayHoliday = dayHolidays.find((h) => str(h.batch || "") === "");
  const holidayAll = sunday || Boolean(allDayHoliday);
  const holidayAllReason = sunday ? "Sunday Holiday" : allDayHoliday ? str(allDayHoliday.reason || "Holiday") : "";

  const admByMember: Record<string, Record<string, unknown>> = {};
  for (const a of admissions) admByMember[str(a.member_id)] = a;
  const subsByMember: Record<string, Record<string, unknown>[]> = {};
  for (const s of subs) {
    const k = str(s.member_id);
    if (!subsByMember[k]) subsByMember[k] = [];
    subsByMember[k].push(s);
  }
  const attByMember: Record<string, Record<string, unknown>> = {};
  for (const a of attendance) attByMember[str(a.member_id)] = a;

  const result = [];
  for (const m of members) {
    const memberId = str(m.member_id);
    const pipeline = normalizePipelineStage(m.member_status);
    if (!includeInactive && pipeline !== "ACTIVE") continue;
    const adm = admByMember[memberId] || {};
    const batch = str(m.batch || adm.batch || "");
    if (batchFilter && batch !== batchFilter) continue;
    const sub = pickPrimarySubscription(subsByMember[memberId] || []);
    const att = attByMember[memberId] || null;
    const batchHoliday = dayHolidays.find((h) => str(h.batch || "") !== "" && str(h.batch) === batch);
    const isHoliday = holidayAll || Boolean(batchHoliday);
    const holidayReason = holidayAll ? holidayAllReason : batchHoliday ? str(batchHoliday.reason || "Holiday") : "";
    result.push({
      member_id: memberId,
      full_name: str(m.full_name),
      mobile: str(m.mobile),
      email: str(m.email),
      batch,
      is_holiday: isHoliday,
      holiday_reason: holidayReason,
      pipeline_status: pipeline,
      plan_name: sub ? str(sub.plan_name) : "",
      expiry_date: sub ? str(sub.expiry_date) : "",
      days_left: sub ? daysLeft(sub.expiry_date) : "",
      subscription_status: sub ? str(sub.status) : "",
      attendance_status: att ? str(att.status) : "",
      attendance_id: att ? str(att.attendance_id) : "",
      marked_by: att ? str(att.marked_by) : "",
      marked_at: att ? str(att.marked_at) : "",
      notes: att ? str(att.notes) : "",
    });
  }
  result.sort((a, b) => String(a.batch || "").localeCompare(String(b.batch || "")) || String(a.full_name).localeCompare(String(b.full_name)));
  return { date, isSunday: sunday, holidayAll, holidayReason: holidayAllReason, members: result };
}

async function listAttendance(payload: Payload) {
  const data = await computeAttendanceData(payload);
  return { ok: true, ...data };
}

async function getAttendanceSummary(payload: Payload) {
  const { date, members } = await computeAttendanceData(payload);
  let present = 0, absent = 0, unmarked = 0;
  for (const m of members) {
    if (m.attendance_status === "PRESENT") present++;
    else if (m.attendance_status === "ABSENT") absent++;
    else unmarked++;
  }
  return { ok: true, date, total: members.length, present, absent, unmarked };
}

async function markAttendance(payload: Payload) {
  const memberId = str(payload.memberId).trim();
  const date = str(payload.date || todayIst());
  const status = str(payload.status).toUpperCase();
  const batch = str(payload.batch).trim();
  const markedBy = str(payload.markedBy || "admin");
  const notes = str(payload.notes);
  if (!memberId) return { ok: false, message: "Member ID is required." };
  if (status !== "PRESENT" && status !== "ABSENT") return { ok: false, message: "Status must be PRESENT or ABSENT." };
  if (isSundayYmd(date)) return { ok: false, message: "Sunday is a holiday. Attendance cannot be marked." };
  const member = await rows("SELECT member_id, full_name, email, mobile, batch FROM members WHERE member_id = ? LIMIT 1", [memberId]);
  if (!member.length) return { ok: false, message: "Member not found." };
  const effectiveBatch = batch || str(member[0].batch);
  const holidays = await rows("SELECT * FROM attendance_holidays");
  const blockingHoliday = holidays.find(
    (h) => str(h.holiday_date) === date && (str(h.batch || "") === "" || str(h.batch) === effectiveBatch)
  );
  if (blockingHoliday) {
    return {
      ok: false,
      message: `Selected date is a holiday (${str(blockingHoliday.reason || "Holiday")})${str(blockingHoliday.batch || "") ? " for batch " + str(blockingHoliday.batch) : ""}. Attendance cannot be marked.`,
    };
  }
  const existing = await rows("SELECT attendance_id, status FROM member_attendance WHERE member_id = ? AND attendance_date = ? LIMIT 1", [memberId, date]);
  const previousStatus = existing.length ? str(existing[0].status) : "";
  const now = nowIst();
  let attendanceId = existing.length ? str(existing[0].attendance_id) : await nextId("member_attendance", "attendance_id", "ATT-", 5);
  if (existing.length) {
    await run("UPDATE member_attendance SET status = ?, batch = ?, marked_by = ?, marked_at = ?, notes = ? WHERE member_id = ? AND attendance_date = ?", [status, effectiveBatch, markedBy, now, notes, memberId, date]);
  } else {
    await run("INSERT INTO member_attendance (attendance_id, member_id, attendance_date, status, batch, marked_by, marked_at, notes) VALUES (?,?,?,?,?,?,?,?)", [attendanceId, memberId, date, status, effectiveBatch, markedBy, now, notes]);
  }
  await appendAudit(markedBy, "staff", "MARK_ATTENDANCE", "Attendance", attendanceId, previousStatus, `${status} ${date}`, "");
  const newlyAbsent = status === "ABSENT" && previousStatus !== "ABSENT";
  return {
    ok: true,
    message: `Marked ${status} for ${date}.`,
    attendanceId,
    status,
    date,
    newlyAbsent,
    wasStatus: previousStatus,
    member: {
      member_id: memberId,
      full_name: str(member[0].full_name),
      email: str(member[0].email),
      mobile: str(member[0].mobile),
      batch: effectiveBatch,
    },
  };
}

async function bulkMarkAttendance(payload: Payload) {
  const date = str(payload.date || todayIst());
  const markedBy = str(payload.markedBy || "admin");
  const records = Array.isArray(payload.records) ? (payload.records as Payload[]) : [];
  let saved = 0;
  const absentMembers: Record<string, unknown>[] = [];
  for (const rec of records) {
    const res = await markAttendance({ ...rec, date, markedBy });
    if (res.ok) {
      saved++;
      if ((res as { newlyAbsent?: boolean }).newlyAbsent && (res as { member?: Record<string, unknown> }).member) {
        absentMembers.push((res as { member: Record<string, unknown> }).member);
      }
    }
  }
  return { ok: true, message: `Attendance saved for ${saved} member(s).`, saved, date, absentMembers };
}

async function getAttendanceHistory(payload: Payload) {
  const memberId = str(payload.memberId);
  const limit = Math.max(1, Math.min(100, Number(payload.limit || 15)));
  if (!memberId) return { ok: false, message: "Member ID is required." };
  const list = await rows("SELECT * FROM member_attendance WHERE member_id = ? ORDER BY attendance_date DESC LIMIT ?", [memberId, limit]);
  return { ok: true, history: list };
}

/* ================= EVENTS ================= */
function slugifyEvent(value: string): string {
  return String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

async function ensureDemoEvent() {
  const existing = await rows("SELECT event_id FROM events WHERE event_id = 'EVT-00001' OR slug = '31st-night-party' LIMIT 1");
  if (existing.length > 0) return;
  const now = nowIst();
  await run(
    `INSERT OR IGNORE INTO events (event_id, slug, title, description, event_date, event_time, venue, price, upi_id, upi_payee_name, upi_note, capacity, active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      "EVT-00001",
      "31st-night-party",
      "31st Night Party",
      "Ring in the new year with Wani's Club Level Up! Music, celebration and great company. Register below, pay via UPI, and your spot will be confirmed by our team.",
      "2026-12-31",
      "8:00 PM",
      "Wani's Club Level Up, Nashik",
      500,
      "levelup@upi",
      "Wani's Club Level Up",
      "31st Night Party",
      0,
      "true",
      now,
      now,
    ]
  );
}

async function listEvents() {
  await ensureDemoEvent();
  const events = await rows("SELECT * FROM events ORDER BY event_date DESC");
  const regs = await rows("SELECT event_id, payment_status FROM event_registrations");
  const counts: Record<string, { total: number; pending: number; approved: number }> = {};
  for (const r of regs) {
    const id = str(r.event_id);
    if (!counts[id]) counts[id] = { total: 0, pending: 0, approved: 0 };
    counts[id].total++;
    const st = str(r.payment_status).toUpperCase();
    if (st === "PENDING") counts[id].pending++;
    if (st === "APPROVED") counts[id].approved++;
  }
  return { ok: true, events: events.map((e) => ({ ...e, registration_count: counts[str(e.event_id)]?.total || 0, pending_count: counts[str(e.event_id)]?.pending || 0, approved_count: counts[str(e.event_id)]?.approved || 0 })) };
}

async function getEventById(eventId: string) {
  const list = await rows("SELECT * FROM events WHERE event_id = ? LIMIT 1", [str(eventId)]);
  return list[0] ? { ok: true, event: list[0] } : { ok: false, message: "Event not found." };
}

async function getPublicEvent(slug: string) {
  await ensureDemoEvent();
  const all = await rows("SELECT * FROM events");
  const match = all.find((e) => str(e.slug) === str(slug));
  if (!match) return { ok: false, message: "Event not found." };
  if (str(match.active) === "false") return { ok: false, message: "Registration for this event is closed." };
  return { ok: true, event: match };
}

async function createEvent(payload: Payload) {
  const title = str(payload.title).trim();
  if (!title) return { ok: false, message: "Event title is required." };
  const price = num(payload.price);
  if (price <= 0) return { ok: false, message: "Price must be greater than 0." };
  const upiId = str(payload.upi_id ?? payload.upiId).trim();
  const upiPayee = str(payload.upi_payee_name ?? payload.upiPayeeName).trim();
  if (!upiId || !upiPayee) return { ok: false, message: "UPI ID and payee name are required." };
  const slug = slugifyEvent(str(payload.slug || title));
  const existing = await rows("SELECT event_id FROM events WHERE slug = ? LIMIT 1", [slug]);
  if (existing.length) return { ok: false, message: "An event with this slug already exists." };
  const eventId = await nextId("events", "event_id", "EVT-", 5);
  const now = nowIst();
  await run(
    `INSERT INTO events (event_id, slug, title, description, event_date, event_time, venue, price, upi_id, upi_payee_name, upi_note, capacity, active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [eventId, slug, title, str(payload.description), str(payload.event_date ?? payload.eventDate), str(payload.event_time ?? payload.eventTime), str(payload.venue), price, upiId, upiPayee, str(payload.upi_note ?? payload.upiNote ?? title), num(payload.capacity), str(payload.active) === "false" ? "false" : "true", now, now]
  );
  await appendAudit("admin", "admin", "CREATE_EVENT", "Event", eventId, "", title, "");
  return { ok: true, message: "Event created.", eventId, slug };
}

async function updateEvent(payload: Payload) {
  const eventId = str(payload.event_id ?? payload.eventId);
  if (!eventId) return { ok: false, message: "Event ID is required." };
  const existing = await rows("SELECT * FROM events WHERE event_id = ? LIMIT 1", [eventId]);
  if (!existing.length) return { ok: false, message: "Event not found." };
  const old = existing[0];
  const title = str(payload.title ?? old.title).trim();
  const slug = slugifyEvent(str(payload.slug ?? old.slug ?? title));
  const price = payload.price !== undefined ? num(payload.price) : num(old.price);
  const upiId = str(payload.upi_id ?? payload.upiId ?? old.upi_id).trim();
  const upiPayee = str(payload.upi_payee_name ?? payload.upiPayeeName ?? old.upi_payee_name).trim();
  if (!title) return { ok: false, message: "Event title is required." };
  if (price <= 0) return { ok: false, message: "Price must be greater than 0." };
  if (!upiId || !upiPayee) return { ok: false, message: "UPI ID and payee name are required." };
  const conflict = await rows("SELECT event_id FROM events WHERE slug = ? AND event_id != ? LIMIT 1", [slug, eventId]);
  if (conflict.length) return { ok: false, message: "Slug already used by another event." };
  await run(
    `UPDATE events SET slug=?, title=?, description=?, event_date=?, event_time=?, venue=?, price=?, upi_id=?, upi_payee_name=?, upi_note=?, capacity=?, active=?, updated_at=? WHERE event_id=?`,
    [
      slug,
      title,
      str(payload.description ?? old.description),
      str(payload.event_date ?? payload.eventDate ?? old.event_date),
      str(payload.event_time ?? payload.eventTime ?? old.event_time),
      str(payload.venue ?? old.venue),
      price,
      upiId,
      upiPayee,
      str(payload.upi_note ?? payload.upiNote ?? old.upi_note),
      payload.capacity !== undefined ? num(payload.capacity) : num(old.capacity),
      payload.active !== undefined ? (str(payload.active) === "false" ? "false" : "true") : str(old.active),
      nowIst(),
      eventId,
    ]
  );
  await appendAudit("admin", "admin", "UPDATE_EVENT", "Event", eventId, str(old.title), title, "");
  return { ok: true, message: "Event updated." };
}

async function deleteEvent(payload: Payload) {
  const eventId = str(payload.event_id ?? payload.eventId);
  if (!eventId) return { ok: false, message: "Event ID is required." };
  await run("DELETE FROM event_registrations WHERE event_id = ?", [eventId]);
  await run("DELETE FROM events WHERE event_id = ?", [eventId]);
  await appendAudit("admin", "admin", "DELETE_EVENT", "Event", eventId, "", "deleted", "");
  return { ok: true, message: "Event deleted." };
}

async function registerForEvent(payload: Payload) {
  await ensureDemoEvent();
  const slug = str(payload.slug).trim();
  const eventIdParam = str(payload.eventId);
  const allEvents = await rows("SELECT * FROM events");
  const event = slug
    ? allEvents.find((e) => str(e.slug) === slug)
    : allEvents.find((e) => str(e.event_id) === eventIdParam);
  if (!event) return { ok: false, message: "Event not found." };
  if (str(event.active) === "false") return { ok: false, message: "Registration for this event is closed." };
  const fullName = str(payload.fullName ?? payload.name).trim();
  const mobile = normMobile(payload.mobile ?? payload.phone);
  const email = normEmail(payload.email);
  const qty = Math.max(1, num(payload.quantity || 1));
  const paymentReference = str(payload.paymentReference ?? payload.payment_reference ?? payload.utr).trim();
  if (!fullName) return { ok: false, message: "Full name is required." };
  if (!mobile) return { ok: false, message: "Mobile number is required." };
  if (!paymentReference) return { ok: false, message: "UPI transaction / UTR reference is required." };

  const eventId = str(event.event_id);
  const existing = await rows(
    "SELECT registration_id, payment_status, amount FROM event_registrations WHERE event_id = ? AND (mobile = ? OR (email = ? AND email != '')) AND payment_status IN ('PENDING','APPROVED') LIMIT 1",
    [eventId, mobile, email]
  );
  if (existing.length) {
    return {
      ok: true,
      duplicate: true,
      registrationId: str(existing[0].registration_id),
      amount: num(existing[0].amount),
      status: str(existing[0].payment_status),
      message: "You already have a registration for this event.",
    };
  }

  const capacity = num(event.capacity);
  if (capacity > 0) {
    const countRows = await rows("SELECT COUNT(*) AS c FROM event_registrations WHERE event_id = ? AND payment_status IN ('PENDING','APPROVED')", [eventId]);
    const used = Number(countRows[0]?.c || 0);
    if (used + qty > capacity) return { ok: false, message: "Sorry, this event is full." };
  }

  const amount = num(event.price) * qty;
  const regId = await nextId("event_registrations", "registration_id", "EVT-REG-", 5);
  await run(
    `INSERT INTO event_registrations (registration_id, event_id, full_name, mobile, email, quantity, amount, payment_status, payment_reference, payment_note, status, rejection_reason, reviewed_by, reviewed_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [regId, eventId, fullName, mobile, email, qty, amount, "PENDING", paymentReference, str(payload.paymentNote ?? payload.payment_note ?? payload.note), "PENDING", "", "", "", nowIst()]
  );
  return {
    ok: true,
    registrationId: regId,
    amount,
    status: "PENDING",
    event: event,
    message: "Registration submitted. Payment is pending admin approval.",
  };
}

async function listEventRegistrations(payload: Payload) {
  await ensureDemoEvent();
  const eventId = str(payload.eventId ?? payload.event_id);
  const statusFilter = str(payload.status).toUpperCase();
  const all = eventId ? await rows("SELECT * FROM event_registrations WHERE event_id = ? ORDER BY created_at DESC", [eventId]) : await rows("SELECT * FROM event_registrations ORDER BY created_at DESC");
  const regs = statusFilter && statusFilter !== "ALL" ? all.filter((r) => str(r.payment_status).toUpperCase() === statusFilter) : all;
  return { ok: true, registrations: regs };
}

async function approveEventRegistration(payload: Payload) {
  const registrationId = str(payload.registrationId ?? payload.registration_id);
  const reviewedBy = str(payload.reviewedBy || "admin");
  if (!registrationId) return { ok: false, message: "Registration ID is required." };
  const list = await rows("SELECT * FROM event_registrations WHERE registration_id = ? LIMIT 1", [registrationId]);
  if (!list.length) return { ok: false, message: "Registration not found." };
  const reg = list[0];
  if (str(reg.payment_status).toUpperCase() === "APPROVED") return { ok: false, message: "Registration already approved." };
  if (str(reg.payment_status).toUpperCase() === "REJECTED") return { ok: false, message: "Registration was rejected." };
  const now = nowIst();
  await run("UPDATE event_registrations SET payment_status = 'APPROVED', status = 'APPROVED', reviewed_by = ?, reviewed_at = ? WHERE registration_id = ?", [reviewedBy, now, registrationId]);
  const paymentId = await nextId("payments", "payment_id", "LU-PAY-", 7);
  await run(
    "INSERT INTO payments (payment_id, member_id, invoice_id, purchase_type, purchase_reference, amount_due, amount_paid, payment_method, payment_reference, payment_date, payment_status, recorded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [paymentId, "", "", "Event", registrationId, num(reg.amount), num(reg.amount), "UPI", str(reg.payment_reference), todayIst(), "Paid", reviewedBy, now]
  );
  await appendAudit(reviewedBy, "admin", "APPROVE_EVENT_REGISTRATION", "EventRegistration", registrationId, "PENDING", "APPROVED", "");
  const events = await rows("SELECT * FROM events WHERE event_id = ? LIMIT 1", [str(reg.event_id)]);
  return { ok: true, message: "Payment approved and registration confirmed.", registration: { ...reg, payment_status: "APPROVED", status: "APPROVED", reviewed_by: reviewedBy, reviewed_at: now }, event: events[0] || {} };
}

async function rejectEventRegistration(payload: Payload) {
  const registrationId = str(payload.registrationId ?? payload.registration_id);
  const reason = str(payload.reason).trim();
  const reviewedBy = str(payload.reviewedBy || "admin");
  if (!registrationId) return { ok: false, message: "Registration ID is required." };
  if (!reason) return { ok: false, message: "Rejection reason is required." };
  const list = await rows("SELECT * FROM event_registrations WHERE registration_id = ? LIMIT 1", [registrationId]);
  if (!list.length) return { ok: false, message: "Registration not found." };
  await run("UPDATE event_registrations SET payment_status = 'REJECTED', status = 'REJECTED', rejection_reason = ?, reviewed_by = ?, reviewed_at = ? WHERE registration_id = ?", [reason, reviewedBy, nowIst(), registrationId]);
  await appendAudit(reviewedBy, "admin", "REJECT_EVENT_REGISTRATION", "EventRegistration", registrationId, "PENDING", "REJECTED", reason);
  return { ok: true, message: "Registration rejected." };
}

async function getEventRegistrationById(registrationId: string) {
  const list = await rows("SELECT * FROM event_registrations WHERE registration_id = ? LIMIT 1", [str(registrationId)]);
  return list[0] || null;
}


async function addHoliday(payload: Payload) {
  const date = str(payload.date ?? payload.holiday_date).trim();
  const scope = str(payload.scope || "ALL").toUpperCase() === "BATCH" ? "BATCH" : "ALL";
  const batch = scope === "BATCH" ? str(payload.batch).trim() : "";
  const reason = str(payload.reason || (scope === "BATCH" ? `Holiday for ${batch}` : "Holiday")).trim();
  const createdBy = str(payload.createdBy || "admin");
  if (!date) return { ok: false, message: "Holiday date is required." };
  if (scope === "BATCH" && !batch) return { ok: false, message: "Batch is required for a batch holiday." };
  if (isSundayYmd(date)) return { ok: false, message: "Sunday is already a weekly holiday." };
  const all = await rows("SELECT * FROM attendance_holidays");
  const existing = all.find((h) => str(h.holiday_date) === date && str(h.batch || "") === batch);
  if (existing) {
    await run("UPDATE attendance_holidays SET reason = ?, created_by = ? WHERE holiday_id = ?", [reason, createdBy, str(existing.holiday_id)]);
    return { ok: true, message: "Holiday updated.", holidayId: str(existing.holiday_id) };
  }
  const id = await nextId("attendance_holidays", "holiday_id", "HOL-", 5);
  await run("INSERT INTO attendance_holidays (holiday_id, holiday_date, batch, reason, created_by, created_at) VALUES (?,?,?,?,?,?)", [id, date, batch, reason, createdBy, nowIst()]);
  await appendAudit(createdBy, "admin", "ADD_HOLIDAY", "AttendanceHoliday", id, "", `${date} ${batch || "ALL"} ${reason}`, "");
  return { ok: true, message: scope === "BATCH" ? `Holiday added for batch ${batch}.` : "Holiday added for all batches.", holidayId: id };
}

async function listHolidays() {
  const list = await rows("SELECT * FROM attendance_holidays ORDER BY holiday_date");
  return { ok: true, holidays: list };
}

async function removeHoliday(payload: Payload) {
  const id = str(payload.holidayId ?? payload.holiday_id);
  if (!id) return { ok: false, message: "Holiday ID is required." };
  await run("DELETE FROM attendance_holidays WHERE holiday_id = ?", [id]);
  await appendAudit("admin", "admin", "REMOVE_HOLIDAY", "AttendanceHoliday", id, "", "deleted", "");
  return { ok: true, message: "Holiday removed." };
}

async function getAdmissionData(payload: Payload) {
  const admissionId = str(payload.admissionId ?? payload.admission_id);
  const memberIdParam = str(payload.memberId ?? payload.member_id);
  const allAdmissions = await rows("SELECT * FROM admissions");
  let admission: Record<string, unknown> | null = null;
  if (admissionId) {
    admission = allAdmissions.find((a) => str(a.admission_id) === admissionId) || null;
  } else if (memberIdParam) {
    const matching = allAdmissions.filter((a) => str(a.member_id) === memberIdParam);
    matching.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    admission = matching[0] || null;
  }
  if (!admission) return { ok: false, message: "Admission not found." };
  const memberId = str(admission.member_id);
  const allMembers = await rows("SELECT * FROM members");
  const member = allMembers.find((m) => str(m.member_id) === memberId) || {};
  const allSubs = await rows("SELECT * FROM member_subscriptions");
  const subs = allSubs.filter((s) => str(s.member_id) === memberId);
  subs.sort((a, b) => String(b.expiry_date || "").localeCompare(String(a.expiry_date || "")));
  return { ok: true, admission, member, subscription: subs[0] || null };
}

async function updateMemberBatch(payload: Payload) {
  const memberId = str(payload.memberId ?? payload.member_id);
  const batch = str(payload.batch).trim();
  if (!memberId) return { ok: false, message: "Member ID is required." };
  const allMembers = await rows("SELECT * FROM members");
  const member = allMembers.find((m) => str(m.member_id) === memberId);
  if (!member) return { ok: false, message: "Member not found." };
  await run("UPDATE members SET batch = ?, updated_at = ? WHERE member_id = ?", [batch, nowIst(), memberId]);
  const ads = (await rows("SELECT * FROM admissions")).filter((a) => str(a.member_id) === memberId);
  if (ads.length) {
    ads.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    await run("UPDATE admissions SET batch = ? WHERE admission_id = ?", [batch, str(ads[0].admission_id)]);
  }
  await appendAudit("admin", "admin", "UPDATE_MEMBER_BATCH", "Member", memberId, str(member.batch), batch, "");
  return { ok: true, message: batch ? `Batch assigned: ${batch}.` : "Batch cleared.", batch };
}

async function getMonthlyAttendanceReport(payload: Payload) {
  const month = str(payload.month || todayIst().slice(0, 7)).trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, message: "Month must be in YYYY-MM format." };
  const batchFilter = str(payload.batch || "").trim();
  const includeInactive = payload.includeInactive === true || str(payload.includeInactive).toLowerCase() === "true";
  const members = await rows("SELECT * FROM members");
  const admissions = await rows("SELECT * FROM admissions");
  const attendance = await rows("SELECT * FROM member_attendance");
  const admByMember: Record<string, Record<string, unknown>> = {};
  for (const a of admissions) {
    const k = str(a.member_id);
    if (!admByMember[k] || str(a.created_at || "") > str(admByMember[k].created_at || "")) admByMember[k] = a;
  }
  const monthAtt = attendance.filter((a) => str(a.attendance_date).startsWith(month));
  const attByMember: Record<string, { present: number; absent: number }> = {};
  for (const a of monthAtt) {
    const k = str(a.member_id);
    if (!attByMember[k]) attByMember[k] = { present: 0, absent: 0 };
    const st = str(a.status).toUpperCase();
    if (st === "PRESENT") attByMember[k].present++;
    else if (st === "ABSENT") attByMember[k].absent++;
  }
  const result = [];
  for (const m of members) {
    const memberId = str(m.member_id);
    const pipeline = normalizePipelineStage(m.member_status);
    if (!includeInactive && pipeline !== "ACTIVE") continue;
    const adm = admByMember[memberId] || {};
    const batch = str(m.batch || adm.batch || "");
    if (batchFilter && batch !== batchFilter) continue;
    const counts = attByMember[memberId] || { present: 0, absent: 0 };
    const total = counts.present + counts.absent;
    const percent = total > 0 ? Math.round((counts.present / total) * 100) : 0;
    result.push({
      member_id: memberId,
      full_name: str(m.full_name),
      mobile: str(m.mobile),
      email: str(m.email),
      batch,
      pipeline_status: pipeline,
      present: counts.present,
      absent: counts.absent,
      total_marked: total,
      attendance_percent: percent,
    });
  }
  result.sort((a, b) => String(a.batch || "").localeCompare(String(b.batch || "")) || String(a.full_name).localeCompare(String(b.full_name)));
  const sumPresent = result.reduce((s, r) => s + r.present, 0);
  const sumAbsent = result.reduce((s, r) => s + r.absent, 0);
  const markedRows = result.filter((r) => r.total_marked > 0);
  const avgPercent = markedRows.length ? Math.round(markedRows.reduce((s, r) => s + r.attendance_percent, 0) / markedRows.length) : 0;
  return {
    ok: true,
    month,
    batch: batchFilter,
    includeInactive,
    members: result,
    summary: { totalMembers: result.length, totalPresent: sumPresent, totalAbsent: sumAbsent, averagePercent: avgPercent },
  };
}

async function processAutoRenewals(payload: Payload) {
  await ensureSchema();
  const asOf = str(payload.asOfDate || todayIst());
  const dryRun = payload.dryRun === true || str(payload.dryRun).toLowerCase() === "true";
  const actor = str(payload.actor || "system");
  const enabledSetting = await getSetting("auto_renewal_enabled");
  const enabled = enabledSetting === "" ? true : enabledSetting.toLowerCase() !== "false";
  const daysBefore = await getSettingNumber("auto_renewal_days_before", 3);

  await refreshSubscriptionStatuses();
  const members = await rows("SELECT * FROM members");
  const memberById: Record<string, Record<string, unknown>> = {};
  for (const m of members) memberById[str(m.member_id)] = m;
  const packages = await rows("SELECT * FROM packages");
  const pkgById: Record<string, Record<string, unknown>> = {};
  for (const p of packages) pkgById[str(p.package_id)] = p;
  let subs = await rows("SELECT * FROM member_subscriptions");

  let created = 0;
  let remindersSent = 0;
  let cancelled = 0;
  let skipped = 0;
  const emails: Record<string, unknown>[] = [];
  const details: Record<string, unknown>[] = [];

  // 1) Close pending auto-renewals for inactive pipeline members + send daily reminders for pending ones
  for (const sub of subs) {
    if (str(sub.renewal_kind).toUpperCase() !== "AUTO") continue;
    if (str(sub.status).toUpperCase() === "CANCELLED" || str(sub.payment_status).toUpperCase() === "CANCELLED") continue;
    if (str(sub.payment_status).toUpperCase() === "PAID") continue;
    const member = memberById[str(sub.member_id)];
    const pipeline = member ? normalizePipelineStage(member.member_status) : "DISCONTINUED";
    if (pipeline !== "ACTIVE") {
      if (!dryRun) {
        await run("UPDATE member_subscriptions SET status = 'CANCELLED', payment_status = 'CANCELLED', cancelled_reason = ?, updated_at = ? WHERE subscription_id = ?", [
          `Member pipeline ${pipeline}`,
          nowIst(),
          str(sub.subscription_id),
        ]);
      }
      cancelled++;
      continue;
    }
    if (!member) continue;
    const paymentStatus = str(sub.payment_status).toUpperCase();
    if (paymentStatus !== "PENDING" && paymentStatus !== "PARTIAL") continue;
    const notifiedDate = str(sub.renewal_notified_at).slice(0, 10);
    if (notifiedDate === asOf) continue; // initial fees-due email already sent today
    if (str(sub.renewal_reminder_last_sent_date) === asOf) continue;
    if (!str(member.email)) continue;
    remindersSent++;
    emails.push({
      type: "reminder",
      subscriptionId: str(sub.subscription_id),
      to: str(member.email),
      memberName: str(member.full_name),
      planName: str(sub.plan_name),
      startDate: str(sub.start_date),
      expiryDate: str(sub.expiry_date),
      feeAmount: num(sub.fee_amount),
      amountPaid: num(sub.amount_paid),
      outstanding: Math.max(0, num(sub.fee_amount) - num(sub.amount_paid)),
      dueDate: str(sub.due_date || sub.expiry_date),
    });
    if (!dryRun) {
      await run("UPDATE member_subscriptions SET renewal_reminder_last_sent_date = ?, updated_at = ? WHERE subscription_id = ?", [asOf, nowIst(), str(sub.subscription_id)]);
    }
  }

  // 2) Create auto-renewals 3 days (configurable) before expiry for active members
  if (enabled) {
    const byMember: Record<string, Record<string, unknown>[]> = {};
    for (const s of subs) {
      const k = str(s.member_id);
      if (!byMember[k]) byMember[k] = [];
      byMember[k].push(s);
    }
    for (const member of members) {
      const pipeline = normalizePipelineStage(member.member_status);
      if (pipeline !== "ACTIVE") continue;
      const memberId = str(member.member_id);
      const memberSubs = (byMember[memberId] || []).filter((s) => str(s.status).toUpperCase() !== "CANCELLED" && str(s.payment_status).toUpperCase() !== "CANCELLED");
      const paidSubs = memberSubs.filter((s) => str(s.payment_status).toUpperCase() === "PAID");
      if (!paidSubs.length) continue;
      const current = paidSubs.reduce((best, cur) => (str(cur.expiry_date) > str(best.expiry_date) ? cur : best), paidSubs[0]);
      if (str(current.auto_renew).toLowerCase() === "false") continue;
      const left = daysLeft(str(current.expiry_date));
      if (left > daysBefore) continue;
      const existingRenewal = memberSubs.some((s) => str(s.renewed_from) === str(current.subscription_id));
      if (existingRenewal) { skipped++; continue; }
      const newerSub = memberSubs.some((s) => str(s.subscription_id) !== str(current.subscription_id) && str(s.expiry_date) > str(current.expiry_date));
      if (newerSub) { skipped++; continue; }

      const pkg = pkgById[str(current.package_id)] || packages.find((p) => str(p.package_name) === str(current.plan_name)) || null;
      const planName = pkg ? str(pkg.package_name) : str(current.plan_name);
      if (!planName) { skipped++; continue; }
      const feeAmount = pkg ? num(pkg.final_price) : num(current.fee_amount);
      if (feeAmount <= 0) { skipped++; continue; }
      const startDate = addDaysYmd(str(current.expiry_date), 1);
      const durationMonths = pkg && str(pkg.duration_unit) === "month" ? num(pkg.duration_value) || 1 : num(current.duration_months);
      const durationDays = pkg && str(pkg.duration_unit) !== "month" ? num(pkg.duration_value) || 30 : num(current.duration_days);
      const validityDays = pkg ? num(pkg.validity_days) : 0;
      const expiryDate = computeExpiryForPlan(startDate, durationMonths, durationDays, validityDays);
      const dueDate = str(current.expiry_date);

      if (dryRun) {
        created++;
        details.push({ memberId, name: str(member.full_name), planName, startDate, expiryDate, feeAmount, dueDate });
        continue;
      }
      const res = await createSubscriptionCore({
        memberId,
        packageId: pkg ? str(pkg.package_id) : str(current.package_id),
        planName,
        durationMonths,
        durationDays,
        validityDays,
        feeAmount,
        amountPaid: 0,
        startDate,
        paymentMethod: "Pending",
        notes: "Auto renewal - fees due",
        autoRenew: true,
        renewedFrom: str(current.subscription_id),
        renewalKind: "AUTO",
        dueDate,
        renewalNotifiedAt: nowIst(),
        renewalReminderLastSentDate: asOf,
      });
      if (res.ok) {
        created++;
        details.push({ memberId, name: str(member.full_name), planName, startDate, expiryDate, feeAmount, dueDate, subscriptionId: res.subscriptionId });
        if (str(member.email)) {
          emails.push({
            type: "fees_due",
            subscriptionId: res.subscriptionId,
            to: str(member.email),
            memberName: str(member.full_name),
            planName,
            startDate,
            expiryDate,
            feeAmount,
            amountPaid: 0,
            outstanding: feeAmount,
            dueDate,
          });
        }
        await appendAudit(actor, "system", "AUTO_RENEWAL_CREATED", "MemberSubscription", str(res.subscriptionId), str(current.subscription_id), "PENDING_PAYMENT", "Auto renewal created");
      } else {
        skipped++;
      }
    }
  }

  return { ok: true, asOf, dryRun, enabled, daysBefore, created, remindersSent, cancelled, skipped, emails, details };
}

