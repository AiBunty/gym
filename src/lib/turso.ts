import { createClient, type Client, type InValue } from "@libsql/client";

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
    `INSERT INTO packages (package_id, package_name, package_type, duration_value, duration_unit, total_shakes, shake_validity, regular_price, final_price, workout_amount, nutrition_amount, discount, effective_from, active, display_order, featured)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(package_id) DO UPDATE SET
       package_name=excluded.package_name, package_type=excluded.package_type, duration_value=excluded.duration_value,
       duration_unit=excluded.duration_unit, total_shakes=excluded.total_shakes, shake_validity=excluded.shake_validity,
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
    await run("UPDATE members SET full_name = ?, fitness_goal = ?, updated_at = ? WHERE member_id = ?", [
      fullName || null,
      goal,
      now,
      memberId,
    ]);
    return { memberId, created: false };
  }
  const memberId = await nextId("members", "member_id", "LU-MEM-", 5);
  await run(
    `INSERT INTO members (member_id, full_name, mobile, email, joining_date, fitness_goal, member_status, digital_portal_enabled, email_verified, email_notifications_enabled, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [memberId, fullName, mobile, email, today, goal, "ACTIVE", "false", "false", "true", now, now]
  );
  return { memberId, created: true };
}

async function createSubscriptionCore(payload: Payload) {
  const memberId = str(payload.memberId).trim();
  if (!memberId) return { ok: false, message: "Member is required." };
  let planName = str(payload.planName).trim();
  let durationMonths = num(payload.durationMonths);
  let durationDays = num(payload.durationDays);
  let feeAmount = num(payload.feeAmount);

  if (payload.packageId) {
    const pkg = await getPackageById(str(payload.packageId));
    if (pkg) {
      if (!planName) planName = str(pkg.package_name);
      if (!feeAmount) feeAmount = num(pkg.final_price);
      if (!durationMonths && !durationDays) {
        if (str(pkg.duration_unit) === "month") durationMonths = num(pkg.duration_value) || 1;
        else durationDays = num(pkg.duration_value) || 30;
      }
    }
  }
  if (!planName) return { ok: false, message: "Plan name is required." };
  if (!durationMonths && !durationDays) return { ok: false, message: "Plan duration is required." };

  const startDate = str(payload.startDate || todayIst());
  const expiryDate = computeSubscriptionExpiry(startDate, durationMonths, durationDays);
  const amountPaid = payload.amountPaid !== undefined && payload.amountPaid !== "" ? num(payload.amountPaid) : feeAmount;
  const paymentStatus = amountPaid >= feeAmount ? "PAID" : amountPaid > 0 ? "PARTIAL" : "PENDING";
  const status = deriveStatus(expiryDate);
  const id = await nextId("member_subscriptions", "subscription_id", "LU-SUB-", 5);
  const now = nowIst();
  await run(
    `INSERT INTO member_subscriptions (subscription_id, member_id, plan_name, duration_months, duration_days, start_date, expiry_date, fee_amount, amount_paid, payment_status, status, payment_method, notes, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      memberId,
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
      now,
      now,
    ]
  );
  return { ok: true, subscriptionId: id, memberId, planName, startDate, expiryDate, status, paymentStatus };
}

async function refreshSubscriptionStatuses() {
  const subs = await rows("SELECT subscription_id, expiry_date, status FROM member_subscriptions");
  for (const s of subs) {
    const current = str(s.status).toUpperCase();
    if (current === "CANCELLED") continue;
    const derived = deriveStatus(str(s.expiry_date));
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
  await run("UPDATE members SET joining_date = ?, member_status = ?, updated_at = ? WHERE member_id = ?", [
    joiningDate,
    "ACTIVE",
    now,
    member.memberId,
  ]);

  const admissionId = await nextId("admissions", "admission_id", "LU-ADM-", 5);
  await run(
    `INSERT INTO admissions (admission_id, member_id, full_name, mobile, email, dob, gender, address, fitness_goal, joining_date, emergency_contact_name, emergency_contact_phone, emergency_contact_relation, health_info, liability_accepted, liability_accepted_at, admission_date, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
    const cancelled = str(s.status).toUpperCase() === "CANCELLED";
    return {
      ...s,
      member_name: str(m.full_name),
      mobile: str(m.mobile),
      email: str(m.email),
      days_left: cancelled ? null : daysLeft(s.expiry_date),
    };
  });
  return { ok: true, subscriptions: result };
}

async function renewMemberSubscription(subscriptionId: string, payload: Payload) {
  const existing = await rows("SELECT * FROM member_subscriptions WHERE subscription_id = ? LIMIT 1", [str(subscriptionId)]);
  if (!existing.length) return { ok: false, message: "Subscription not found." };
  const old = existing[0];
  let startDate = str(payload.startDate);
  if (!startDate) {
    const oldExpiry = str(old.expiry_date);
    const today = todayIst();
    startDate = oldExpiry && oldExpiry >= today ? addDaysYmd(oldExpiry, 1) : today;
  }
  return createSubscriptionCore({
    memberId: old.member_id,
    planName: payload.planName || old.plan_name,
    durationMonths: payload.durationMonths !== undefined ? payload.durationMonths : old.duration_months,
    durationDays: payload.durationDays !== undefined ? payload.durationDays : old.duration_days,
    feeAmount: payload.feeAmount !== undefined ? payload.feeAmount : old.fee_amount,
    amountPaid: payload.amountPaid !== undefined ? payload.amountPaid : payload.feeAmount !== undefined ? payload.feeAmount : old.fee_amount,
    startDate,
    paymentMethod: payload.paymentMethod || old.payment_method,
    notes: payload.notes || "Renewal",
  });
}

async function updateSubscriptionStatus(subscriptionId: string, status: string) {
  const st = str(status).toUpperCase();
  if (["ACTIVE", "CANCELLED"].indexOf(st) === -1) return { ok: false, message: "Invalid status." };
  const existing = await rows("SELECT expiry_date FROM member_subscriptions WHERE subscription_id = ? LIMIT 1", [
    str(subscriptionId),
  ]);
  if (!existing.length) return { ok: false, message: "Subscription not found." };
  const finalStatus = st === "CANCELLED" ? "CANCELLED" : deriveStatus(str(existing[0].expiry_date));
  await run("UPDATE member_subscriptions SET status = ?, updated_at = ? WHERE subscription_id = ?", [
    finalStatus,
    nowIst(),
    str(subscriptionId),
  ]);
  return { ok: true, message: "Subscription status updated to " + finalStatus + "." };
}

async function listMembershipPipeline() {
  await refreshSubscriptionStatuses();
  const members = await rows("SELECT * FROM members");
  const subs = await rows("SELECT * FROM member_subscriptions");
  const admissions = await rows("SELECT * FROM admissions");

  const admissionByMember: Record<string, Record<string, unknown>> = {};
  for (const a of admissions) admissionByMember[str(a.member_id)] = a;

  const latestSubByMember: Record<string, Record<string, unknown>> = {};
  for (const s of subs) {
    const key = str(s.member_id);
    if (!latestSubByMember[key] || str(s.expiry_date) > str(latestSubByMember[key].expiry_date)) {
      latestSubByMember[key] = s;
    }
  }

  const result = members.map((m) => {
    const adm = admissionByMember[str(m.member_id)] || {};
    const sub = latestSubByMember[str(m.member_id)] || null;
    const cancelled = sub && str(sub.status).toUpperCase() === "CANCELLED";
    return {
      member_id: m.member_id,
      full_name: m.full_name,
      mobile: m.mobile,
      email: m.email,
      joining_date: m.joining_date,
      fitness_goal: m.fitness_goal,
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
  let collected = 0;
  let outstanding = 0;
  for (const sub of subs) {
    const status = str(sub.status).toUpperCase();
    if (status === "ACTIVE") activeSubs++;
    else if (status === "EXPIRING_SOON") {
      activeSubs++;
      expiringSoon++;
    } else if (status === "EXPIRED") expired++;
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
    switch (action) {
      case "getPackages":
      case "listPackagesAdmin":
        return { ok: true, status: 200, data: await getPackages() };
      case "savePackage":
        return { ok: true, status: 200, data: await savePackage((payload.package as Payload) || payload) };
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
        return { ok: true, status: 200, data: await updateSubscriptionStatus(str(payload.subscriptionId), str(payload.status)) };
      case "listMembershipPipeline":
        return { ok: true, status: 200, data: await listMembershipPipeline() };
      case "getMembershipSummary":
        return { ok: true, status: 200, data: await getMembershipSummary() };
      default:
        return null;
    }
  } catch (error) {
    console.error("Turso action error:", action, error);
    return { ok: false, status: 500, data: { ok: false, message: "Database error." } };
  }
}
