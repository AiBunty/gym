var SPREADSHEET_ID = "1dQosymyc5l_6wcPTjIip3M3wqj8jINH9eIY7NA5-KU8";
var CMS_SHEET_NAME = "CMS";
var SUBMISSIONS_SHEET_NAME = "Submissions";
var TRIAL_USERS_SHEET_NAME = "Trial Users";
var ADMIN_CREDS_SHEET_NAME = "Admin Credentials";
var ADMIN_USERS_SHEET_NAME = "Admin Users";
var ADMIN_OTPS_SHEET_NAME = "Admin OTPs";
var LAP_REGISTRATIONS_SHEET_NAME = "LAP Registrations";
var LAP_PLANS_SHEET_NAME = "LAP Plans";
var PERSONAL_TRAINING_SHEET_NAME = "Personal Training";

// 2027 module sheet names (non-destructive additions)
var SETTINGS_SHEET_NAME = "Settings";
var MEMBERS_SHEET_NAME = "Members";
var PACKAGES_SHEET_NAME = "Packages";
var WORKOUT_MEMBERSHIPS_SHEET_NAME = "Workout_Memberships";
var NUTRITION_SUBSCRIPTIONS_SHEET_NAME = "Nutrition_Subscriptions";
var COMBO_SUBSCRIPTIONS_SHEET_NAME = "Combo_Subscriptions";
var SHAKE_REQUESTS_SHEET_NAME = "Shake_Requests";
var SHAKE_TRANSACTIONS_SHEET_NAME = "Shake_Transactions";
var PAYMENTS_SHEET_NAME = "Payments";
var INVOICES_SHEET_NAME = "Invoices";
var INVOICE_ITEMS_SHEET_NAME = "Invoice_Items";
var ACCOUNTING_LEDGER_SHEET_NAME = "Accounting_Ledger";
var ACCOUNTS_MASTER_SHEET_NAME = "Accounts_Master";
var EXPENSES_SHEET_NAME = "Expenses";
var EMAIL_TEMPLATES_SHEET_NAME = "Email_Templates";
var EMAIL_QUEUE_SHEET_NAME = "Email_Queue";
var EMAIL_LOGS_SHEET_NAME = "Email_Logs";
var AUTH_OTP_SHEET_NAME = "Auth_OTP";
var USER_SESSIONS_SHEET_NAME = "User_Sessions";
var POLICY_ACCEPTANCE_SHEET_NAME = "Policy_Acceptance";
var AUDIT_LOGS_SHEET_NAME = "Audit_Logs";

function doGet(e) {
  try {
    ensureCoreSheetsInitialized_();
    ensureAdminCredentialsInitialized_();
    ensureAdminUsersInitialized_();
    ensureAdminOtpsInitialized_();
    syncRequestedDefaultAdminCredentials_();
    const data = getCmsData_();
    return jsonResponse_({ ok: true, ...data });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: String(err && err.message ? err.message : err),
    });
  }
}

function doPost(e) {
  try {
    ensureCoreSheetsInitialized_();
    ensureAdminCredentialsInitialized_();
    ensureAdminUsersInitialized_();
    ensureAdminOtpsInitialized_();
    syncRequestedDefaultAdminCredentials_();
    const body = parseJsonBody_(e);
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String((body && body.action) || params.action || "");
    const username = String((body && body.username) || params.username || "");
    const password = String((body && body.password) || params.password || "");

    if (action === "saveCms") {
      saveCmsData_(body.data || {});
      return jsonResponse_({ ok: true, message: "CMS saved." });
    }

    if (action === "getRegistrations") {
      const registrations = getRegistrations_();
      return jsonResponse_({ ok: true, registrations });
    }

    if (action === "submitTrial") {
      saveTrialUser_(body.data || {});
      return jsonResponse_({ ok: true, message: "Trial submitted." });
    }

    if (action === "validateAdmin") {
      const isValid = validateAdminCredentials_(username, password);
      if (!isValid) {
        return jsonResponse_({ ok: false, message: "Invalid credentials" });
      }
      return jsonResponse_({ ok: true, message: "Valid credentials" });
    }

    if (action === "requestAdminOtp") {
      const result = requestAdminOtp_(username);
      return jsonResponse_(result);
    }

    if (action === "verifyAdminOtp") {
      const otp = String((body && body.otp) || params.otp || "");
      const result = verifyAdminOtp_(username, otp);
      return jsonResponse_(result);
    }

    if (action === "addAdminUser") {
      const email = String((body && body.email) || params.email || "").trim().toLowerCase();
      const result = addAdminUser_(email);
      return jsonResponse_(result);
    }

    if (action === "migrate2027") {
      ensureDatabaseMigrated2027_();
      return jsonResponse_({ ok: true, message: "2027 database migration complete." });
    }

    if (action === "getPackages") {
      ensureDatabaseMigrated2027_();
      return jsonResponse_({ ok: true, packages: getAllPackages_() });
    }

    if (action === "createWorkoutPurchase") {
      return jsonResponse_(createWorkoutPurchase_(body || {}));
    }

    if (action === "createNutritionPurchase") {
      return jsonResponse_(createNutritionPurchase_(body || {}));
    }

    if (action === "createComboPurchase") {
      return jsonResponse_(createComboPurchase_(body || {}));
    }

    if (action === "createShakeRequest") {
      return jsonResponse_(createShakeRequest_(body || {}));
    }

    if (action === "cancelShakeRequest") {
      return jsonResponse_(cancelShakeRequest_(body.requestId, body.memberId));
    }

    if (action === "listShakeRequests") {
      return jsonResponse_(listShakeRequests_(body.status));
    }

    if (action === "approveShakeRequest") {
      return jsonResponse_(approveShakeRequest_(body.requestId, body.approvedBy));
    }

    if (action === "rejectShakeRequest") {
      return jsonResponse_(rejectShakeRequest_(body.requestId, body.reason, body.rejectedBy));
    }

    if (action === "redeemShakeDirect") {
      return jsonResponse_(redeemShakeDirect_(body || {}));
    }

    if (action === "reverseShakeTransaction") {
      return jsonResponse_(reverseShakeTransaction_(body.transactionId, body.reason, body.adminId));
    }

    if (action === "getSubscriptionCard") {
      return jsonResponse_(getSubscriptionCard_(body.subscriptionId));
    }

    if (action === "recordPayment") {
      return jsonResponse_(recordPayment_(body || {}));
    }

    if (action === "requestMemberOtp") {
      return jsonResponse_(requestMemberOtp_(body.email));
    }

    if (action === "verifyMemberOtp") {
      return jsonResponse_(verifyMemberOtp_(body.email, body.otp));
    }

    if (action === "getMemberDashboard") {
      if (body.sessionToken) {
        return jsonResponse_(getMemberDashboardBySession_(body.sessionToken));
      }
      return jsonResponse_(getMemberDashboard_(body.memberId));
    }

    if (action === "publishPolicy") {
      return jsonResponse_(publishPolicy_(body.policyType, body.content, body.publishedBy));
    }
    if (action === "getPublishedPolicy") {
      return jsonResponse_(getPublishedPolicy_(body.policyType));
    }
    if (action === "policyVersionHistory") {
      return jsonResponse_(policyVersionHistory_(body.policyType));
    }
    if (action === "acceptPolicy") {
      return jsonResponse_(acceptPolicy_(body || {}));
    }
    if (action === "savePackage") {
      return jsonResponse_(savePackage_(body.package || body, body.actorEmail));
    }
    if (action === "listPackagesAdmin") {
      return jsonResponse_(listPackagesAdmin_());
    }
    if (action === "computeLateFee") {
      return jsonResponse_(computeLateFee_(body.dueDate, body.asOfDate));
    }
    if (action === "queueNotification") {
      return jsonResponse_(queueNotification_(body || {}));
    }
    if (action === "listEmailQueue") {
      return jsonResponse_(listEmailQueue_());
    }
    if (action === "listMembers") {
      return jsonResponse_(listMembers_());
    }
    if (action === "getAuditLogs") {
      return jsonResponse_(getAuditLogs_());
    }
    if (action === "getDashboardSummary") {
      return jsonResponse_(getDashboardSummary_(body.asOfDate));
    }
    if (action === "getReports") {
      return jsonResponse_(getReports_(body.type));
    }

    if (action === "createLead") {
      return jsonResponse_(createLead_(body || {}));
    }
    if (action === "listLeads") {
      return jsonResponse_(listLeads_());
    }
    if (action === "updateLeadStage") {
      return jsonResponse_(updateLeadStage_(body.leadId, body.stage, body.assignedTo));
    }
    if (action === "addLeadNote") {
      return jsonResponse_(addLeadNote_(body || {}));
    }
    if (action === "listLeadNotes") {
      return jsonResponse_(listLeadNotes_(body.leadId));
    }
    if (action === "unsubscribeEmail") {
      return jsonResponse_(unsubscribeEmail_(body.email, body.source));
    }
    if (action === "createAdmission") {
      return jsonResponse_(createAdmission_(body || {}));
    }
    if (action === "listAdmissions") {
      return jsonResponse_(listAdmissions_());
    }
    if (action === "listMembershipPipeline") {
      return jsonResponse_(listMembershipPipeline_());
    }
    if (action === "updateMemberPipeline") {
      return jsonResponse_(updateMemberPipeline_(body.memberId, body.stage));
    }
    if (action === "listMemberSubscriptions") {
      return jsonResponse_(listMemberSubscriptions_());
    }
    if (action === "createMemberSubscription") {
      return jsonResponse_(createMemberSubscription_(body || {}));
    }
    if (action === "renewMemberSubscription") {
      return jsonResponse_(renewMemberSubscription_(body.subscriptionId, body.plan || {}));
    }
    if (action === "updateSubscriptionStatus") {
      return jsonResponse_(updateSubscriptionStatus_(body.subscriptionId, body.status));
    }
    if (action === "getMembershipSummary") {
      return jsonResponse_(getMembershipSummary_());
    }
    if (action === "exportAllData") {
      return jsonResponse_(exportAllData_(body.secret || params.secret));
    }

    if (action === "setAdminCredentials") {
      setAdminCredentials_(username, password);
      return jsonResponse_({ ok: true, message: "Admin credentials saved." });
    }

    if (action === "getTrialUsers") {
      const users = getTrialUsers_();
      return jsonResponse_({ ok: true, data: { users } });
    }

    if (action === "getPaymentUsers") {
      const users = getPaymentUsers_();
      return jsonResponse_({ ok: true, data: { users } });
    }

    if (action === "getPersonalTrainingUsers") {
      const users = getPersonalTrainingUsers_();
      return jsonResponse_({ ok: true, data: { users } });
    }

    if (action === "deleteUser") {
      deleteUser_(body.sheetName || "Submissions", body.rowIndex || 0);
      return jsonResponse_({ ok: true, message: "User deleted." });
    }

    if (action === "updatePaymentStatus") {
      updatePaymentStatus_(body.rowIndex || 0, body.paidStatus || "UNPAID");
      return jsonResponse_({ ok: true, message: "Payment status updated." });
    }

    if (action === "togglePlan") {
      togglePlanStatus_(body.planIndex || 0);
      return jsonResponse_({ ok: true, message: "Plan toggled." });
    }

    if (action === "toggleBatchTiming") {
      toggleBatchTimingStatus_(body.batchType || "", body.timingIndex || 0);
      return jsonResponse_({ ok: true, message: "Batch timing toggled." });
    }

    if (action === "initializeLapTabs") {
      const result = initializeLapTabs_();
      return jsonResponse_({ ok: true, message: "LAP tabs initialized.", data: result });
    }

    saveSubmission_(body || {});
    return jsonResponse_({ ok: true, message: "Submission saved." });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: String(err && err.message ? err.message : err),
    });
  }
}

function parseJsonBody_(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  return JSON.parse(e.postData.contents);
}

function ensureCoreSheetsInitialized_() {
  getOrCreateSheet_(SUBMISSIONS_SHEET_NAME, [
    "timestamp",
    "formType",
    "source",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "planPrice",
    "batch",
    "goal",
    "notes",
    "dataJson",
  ]);

  getOrCreateSheet_(TRIAL_USERS_SHEET_NAME, [
    "timestamp",
    "name",
    "email",
    "phone",
    "age",
    "interests",
    "submittedAt",
  ]);

  getOrCreateSheet_(LAP_REGISTRATIONS_SHEET_NAME, [
    "timestamp",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "startDate",
    "endDate",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "comboPrice",
    "goal",
    "notes",
    "dataJson",
  ]);

  getOrCreateSheet_(LAP_PLANS_SHEET_NAME, [
    "planId",
    "title",
    "startDate",
    "endDate",
    "registrationCutoffHours",
    "registrationCutoffAt",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "pricingMode",
    "comboPrice",
    "registrationFormEnabled",
    "status",
    "description",
    "activities",
    "dailyChecklist",
    "updatedAt",
  ]);

  getOrCreateSheet_(PERSONAL_TRAINING_SHEET_NAME, [
    "timestamp",
    "submittedAt",
    "name",
    "phone",
    "email",
    "goal",
    "preferredSlot",
    "notes",
    "planName",
    "planPrice",
    "dataJson",
  ]);

  ensureLapPlansSheetSeeded_();
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getOrCreateSheet_(name, headers) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);
  }

  if (headers && headers.length > 0 && sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }

  return sheet;
}

function getCmsData_() {
  const sheet = getOrCreateSheet_(CMS_SHEET_NAME, ["key", "value"]);

  if (sheet.getLastRow() < 2) {
    const defaults = {
      pricingPlans: [
        {
          name: "1 Month",
          price: "2500",
          features: ["All Gym Access", "Group Classes", "FREE Daily Energy Booster! 🥤"],
          attendance: "Physical Attendance",
          highlight: false,
        },
        {
          name: "3 Months",
          price: "7000",
          features: ["All Gym Access", "Group Classes", "FREE Daily Energy Booster! 🥤", "Save ₹500 vs monthly"],
          attendance: "Physical Attendance",
          highlight: false,
        },
        {
          name: "6 Months",
          price: "13000",
          features: ["All Gym Access", "Group Classes", "FREE Daily Energy Booster! 🥤", "Personalized Goal Setting", "Best Value for results!"],
          attendance: "Physical Attendance",
          highlight: true,
        },
        {
          name: "Online Class",
          price: "1800",
          features: ["Live Online Sessions", "Coach-Guided Workouts", "Single Online Membership Plan"],
          attendance: "Online Attendance",
          highlight: false,
        },
      ],
      batchTimings: {
        morning: ["6:00 AM", "7:00 AM", "8:00 AM"],
        evening: ["5:00 PM", "7:00 PM"],
        note: "Note: 4 PM & 6 PM slots are reserved for Personal Training",
      },
      featuredEvent: {
        enabled: false,
        title: "Featured Offering",
        subtitle: "",
        offerings: [],
        products: [],
        ctaText: "Contact Us",
      },
      trialPromo: {
        enabled: true,
        includeShake: true,
        badge: "Limited Offer",
        title: "Free 2-Day Trial + Shake",
        titleWithoutShake: "Free 2-Day Trial",
        description: "We are offering a 2-day free trial + 1 complimentary shake. Fill the trial form to register and visit the club without any calls.",
        descriptionWithoutShake: "We are offering a 2-day free trial. Fill the trial form to register and visit the club without any calls.",
        ctaText: "Claim Free Trial + Shake",
        ctaTextWithoutShake: "Claim Free Trial",
      },
      whatsappNumber: "919158243377",
      lapRegistrationEnabled: true,
      lapPlans: getDefaultLapPlans_(),
      personalTraining: {
        enabled: true,
        title: "Personal Training",
        price: "8000",
        imageUrl: "https://images.unsplash.com/photo-1571019613914-85f342c55f55?auto=format&fit=crop&w=1200&q=80",
        description: "One-on-one coaching focused on body transformation and accountability.",
        features: ["Customized workout", "Weekly progress tracking", "Diet coaching", "Direct trainer attention"],
        ctaText: "Book Personal Training",
      },
      emailSettings: {
        enabled: false,
        provider: "gmail",
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        user: "",
        password: "",
        fromName: "Wani's Club Level Up",
        fromEmail: "",
        adminNotifyEmails: ["sayaliwani97@gmail.com"],
      },
      emailTemplates: {
        userSubject: "Welcome to Wani's Club Level Up",
        userHtml: "<div><h2>Hi {{name}}, welcome!</h2><p>Thanks for your submission for {{program}}.</p></div>",
        userText: "Hi {{name}}, thanks for your submission for {{program}}.",
        adminSubject: "New Website Form Submission - {{formType}}",
        adminHtml: "<div><h2>New Submission</h2><p>{{name}} | {{email}} | {{phone}} | {{program}}</p></div>",
        adminText: "New submission: {{name}} | {{email}} | {{phone}} | {{program}} | {{submittedAt}}",
      },
    };

    seedCmsSheet_(defaults);
    syncLapPlansSheet_(defaults.lapPlans);
    return defaults;
  }

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  const result = {};

  rows.forEach(function (row) {
    const key = String(row[0] || "").trim();
    const rawValue = String(row[1] || "").trim();
    if (!key) return;

    try {
      result[key] = rawValue ? JSON.parse(rawValue) : null;
    } catch (err) {
      result[key] = null;
    }
  });

  return {
    pricingPlans: Array.isArray(result.pricingPlans) ? result.pricingPlans : [],
    batchTimings: result.batchTimings || { morning: [], evening: [], note: "" },
    featuredEvent: result.featuredEvent || {
      enabled: false,
      title: "",
      subtitle: "",
      offerings: [],
      products: [],
      ctaText: "",
    },
    trialPromo: result.trialPromo || {
      enabled: true,
      includeShake: true,
      badge: "Limited Offer",
      title: "Free 2-Day Trial + Shake",
      titleWithoutShake: "Free 2-Day Trial",
      description: "We are offering a 2-day free trial + 1 complimentary shake. Fill the trial form to register and visit the club without any calls.",
      descriptionWithoutShake: "We are offering a 2-day free trial. Fill the trial form to register and visit the club without any calls.",
      ctaText: "Claim Free Trial + Shake",
      ctaTextWithoutShake: "Claim Free Trial",
    },
    whatsappNumber: (function () {
      const digits = result.whatsappNumber != null ? String(result.whatsappNumber).replace(/\D/g, "") : "";
      return digits.length >= 10 ? digits : "919158243377";
    })(),
    lapRegistrationEnabled: result.lapRegistrationEnabled === undefined ? true : Boolean(result.lapRegistrationEnabled),
    lapPlans: Array.isArray(result.lapPlans) && result.lapPlans.length > 0 ? result.lapPlans : getLapPlansFromSheet_(),
    personalTraining: result.personalTraining || {
      enabled: true,
      title: "Personal Training",
      price: "8000",
      imageUrl: "https://images.unsplash.com/photo-1571019613914-85f342c55f55?auto=format&fit=crop&w=1200&q=80",
      description: "One-on-one coaching focused on body transformation and accountability.",
      features: ["Customized workout", "Weekly progress tracking", "Diet coaching", "Direct trainer attention"],
      ctaText: "Book Personal Training",
    },
    emailSettings: result.emailSettings || {
      enabled: false,
      provider: "gmail",
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      user: "",
      password: "",
      fromName: "Wani's Club Level Up",
      fromEmail: "",
      adminNotifyEmails: [],
    },
    emailTemplates: result.emailTemplates || {
      userSubject: "Welcome to Wani's Club Level Up",
      userHtml: "<div><h2>Hi {{name}}, welcome!</h2><p>Thanks for your submission for {{program}}.</p></div>",
      userText: "Hi {{name}}, thanks for your submission for {{program}}.",
      adminSubject: "New Website Form Submission - {{formType}}",
      adminHtml: "<div><h2>New Submission</h2><p>{{name}} | {{email}} | {{phone}} | {{program}}</p></div>",
      adminText: "New submission: {{name}} | {{email}} | {{phone}} | {{program}} | {{submittedAt}}",
    },
  };
}

function seedCmsSheet_(data) {
  const sheet = getOrCreateSheet_(CMS_SHEET_NAME, ["key", "value"]);
  const values = [
    ["pricingPlans", JSON.stringify(data.pricingPlans || [])],
    ["batchTimings", JSON.stringify(data.batchTimings || {})],
    ["featuredEvent", JSON.stringify(data.featuredEvent || {})],
    ["trialPromo", JSON.stringify(data.trialPromo || getDefaultTrialPromo_())],
    ["whatsappNumber", JSON.stringify(String(data.whatsappNumber || "919158243377").replace(/\D/g, ""))],
    ["lapRegistrationEnabled", JSON.stringify(data.lapRegistrationEnabled !== false)],
    ["lapPlans", JSON.stringify(data.lapPlans || getDefaultLapPlans_())],
    ["personalTraining", JSON.stringify(data.personalTraining || {})],
    ["emailSettings", JSON.stringify(data.emailSettings || {})],
    ["emailTemplates", JSON.stringify(data.emailTemplates || {})],
  ];

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }

  sheet.getRange(2, 1, values.length, 2).setValues(values);
}

function saveCmsData_(data) {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid CMS payload.");
  }

  const sheet = getOrCreateSheet_(CMS_SHEET_NAME, ["key", "value"]);
  const map = {
    pricingPlans: JSON.stringify(data.pricingPlans || []),
    batchTimings: JSON.stringify(data.batchTimings || {}),
    featuredEvent: JSON.stringify(data.featuredEvent || {}),
    trialPromo: JSON.stringify(data.trialPromo || {}),
    whatsappNumber: JSON.stringify(String(data.whatsappNumber || "919158243377").replace(/\D/g, "")),
    lapRegistrationEnabled: JSON.stringify(data.lapRegistrationEnabled !== false),
    lapPlans: JSON.stringify(data.lapPlans || []),
    personalTraining: JSON.stringify(data.personalTraining || {}),
    emailSettings: JSON.stringify(data.emailSettings || {}),
    emailTemplates: JSON.stringify(data.emailTemplates || {}),
  };

  const existing = sheet.getLastRow() >= 2 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues() : [];
  const keyToRow = {};

  existing.forEach(function (row, index) {
    keyToRow[String(row[0])] = index + 2;
  });

  Object.keys(map).forEach(function (key) {
    const rowIndex = keyToRow[key];
    if (rowIndex) {
      sheet.getRange(rowIndex, 2).setValue(map[key]);
    } else {
      sheet.appendRow([key, map[key]]);
    }
  });

  syncLapPlansSheet_(Array.isArray(data.lapPlans) ? data.lapPlans : []);
}

function getDefaultLapPlans_() {
  return [
    {
      title: "LAP 1 - 7 Day Demo",
      startDate: "2026-03-25",
      endDate: "2026-03-31",
      numberOfDays: 7,
      lapCharges: "4999",
      shakeCharges: "1200",
      pricingMode: "combo",
      comboPrice: "5999",
      registrationCutoffHours: 6,
      description: "Demo LAP batch with complete daily accountability and guided transformation.",
      activities: [
        "Registration form",
        "Daily weight photo submission",
        "Daily water intake noting",
        "Daily meal pics",
        "Daily habits tracking",
      ],
      dailyChecklist: [
        "Maintain good habits",
        "Complete 8 hrs sleep cycle",
        "Follow diet",
      ],
      registrationFormEnabled: true,
      status: "live",
    },
    {
      title: "LAP Next Month - 15 April",
      startDate: "2026-04-15",
      endDate: "2026-04-24",
      numberOfDays: 10,
      lapCharges: "6999",
      shakeCharges: "1500",
      pricingMode: "combo",
      comboPrice: "7999",
      registrationCutoffHours: 6,
      description: "Upcoming next-month LAP session with full tracking and coaching.",
      activities: [
        "Registration form",
        "Daily weight photo submission",
        "Daily water intake noting",
        "Daily meal pics",
        "Daily habits tracking",
      ],
      dailyChecklist: [
        "Maintain good habits",
        "Complete 8 hrs sleep cycle",
        "Follow diet",
      ],
      registrationFormEnabled: true,
      status: "upcoming",
    },
  ];
}

function ensureLapPlansSheetSeeded_() {
  const sheet = getOrCreateSheet_(LAP_PLANS_SHEET_NAME, [
    "planId",
    "title",
    "startDate",
    "endDate",
    "registrationCutoffHours",
    "registrationCutoffAt",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "pricingMode",
    "comboPrice",
    "registrationFormEnabled",
    "status",
    "description",
    "activities",
    "dailyChecklist",
    "updatedAt",
  ]);

  if (sheet.getLastRow() > 1) {
    return;
  }

  syncLapPlansSheet_(getDefaultLapPlans_());
}

function syncLapPlansSheet_(plans) {
  const safePlans = Array.isArray(plans) && plans.length > 0 ? plans : getDefaultLapPlans_();
  const sheet = getOrCreateSheet_(LAP_PLANS_SHEET_NAME, [
    "planId",
    "title",
    "startDate",
    "endDate",
    "registrationCutoffHours",
    "registrationCutoffAt",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "pricingMode",
    "comboPrice",
    "registrationFormEnabled",
    "status",
    "description",
    "activities",
    "dailyChecklist",
    "updatedAt",
  ]);

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 17).clearContent();
  }

  const values = safePlans.map(function (plan, index) {
    var cutoffHours = Number(plan.registrationCutoffHours || 6);
    if (!isFinite(cutoffHours) || cutoffHours <= 0) {
      cutoffHours = 6;
    }

    var cutoffAt = "";
    if (plan.startDate) {
      var start = new Date(String(plan.startDate) + "T00:00:00");
      if (!isNaN(start.getTime())) {
        start.setHours(start.getHours() - cutoffHours);
        cutoffAt = start.toISOString();
      }
    }

    return [
      "LAP-" + (index + 1),
      String(plan.title || ""),
      String(plan.startDate || ""),
      String(plan.endDate || ""),
      cutoffHours,
      cutoffAt,
      Number(plan.numberOfDays || 0),
      String(plan.lapCharges || ""),
      String(plan.shakeCharges || ""),
      String(plan.pricingMode || "separate"),
      String(plan.comboPrice || ""),
      Boolean(plan.registrationFormEnabled),
      String(plan.status || "upcoming"),
      String(plan.description || ""),
      JSON.stringify(Array.isArray(plan.activities) ? plan.activities : []),
      JSON.stringify(Array.isArray(plan.dailyChecklist) ? plan.dailyChecklist : []),
      new Date().toISOString(),
    ];
  });

  sheet.getRange(2, 1, values.length, 17).setValues(values);
}

function getLapPlansFromSheet_() {
  const sheet = getOrCreateSheet_(LAP_PLANS_SHEET_NAME, [
    "planId",
    "title",
    "startDate",
    "endDate",
    "registrationCutoffHours",
    "registrationCutoffAt",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "pricingMode",
    "comboPrice",
    "registrationFormEnabled",
    "status",
    "description",
    "activities",
    "dailyChecklist",
    "updatedAt",
  ]);

  if (sheet.getLastRow() < 2) {
    return getDefaultLapPlans_();
  }

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 17).getValues();
  return rows
    .map(function (row) {
      const title = String(row[1] || "");
      if (!title) return null;

      var activities = [];
      var dailyChecklist = [];

      try {
        activities = JSON.parse(String(row[14] || "[]"));
      } catch (err) {
        activities = [];
      }

      try {
        dailyChecklist = JSON.parse(String(row[15] || "[]"));
      } catch (err) {
        dailyChecklist = [];
      }

      var cutoffHours = Number(row[4] || 6);
      if (!isFinite(cutoffHours) || cutoffHours <= 0) {
        cutoffHours = 6;
      }

      return {
        title: title,
        startDate: String(row[2] || ""),
        endDate: String(row[3] || ""),
        registrationCutoffHours: cutoffHours,
        numberOfDays: Number(row[6] || 0),
        lapCharges: String(row[7] || ""),
        shakeCharges: String(row[8] || ""),
        pricingMode: String(row[9] || "separate"),
        comboPrice: String(row[10] || ""),
        registrationFormEnabled: String(row[11]) === "true" || row[11] === true,
        status: String(row[12] || "upcoming"),
        description: String(row[13] || ""),
        activities: Array.isArray(activities) ? activities : [],
        dailyChecklist: Array.isArray(dailyChecklist) ? dailyChecklist : [],
      };
    })
    .filter(function (plan) { return !!plan; });
}

function initializeLapTabs_() {
  ensureCoreSheetsInitialized_();
  const plansSheet = getOrCreateSheet_(LAP_PLANS_SHEET_NAME, []);
  const registrationsSheet = getOrCreateSheet_(LAP_REGISTRATIONS_SHEET_NAME, []);

  return {
    plansSheet: LAP_PLANS_SHEET_NAME,
    registrationsSheet: LAP_REGISTRATIONS_SHEET_NAME,
    plansRows: plansSheet.getLastRow(),
    registrationsRows: registrationsSheet.getLastRow(),
  };
}

function saveSubmission_(payload) {
  const sheet = getOrCreateSheet_(SUBMISSIONS_SHEET_NAME, [
    "timestamp",
    "formType",
    "source",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "planPrice",
    "batch",
    "goal",
    "notes",
    "dataJson",
    "paidStatus",
  ]);

  ensureSubmissionsPaidStatusColumn_(sheet);

  const data = payload && payload.data && typeof payload.data === "object" ? payload.data : {};

  const row = [
    new Date(),
    String(payload.formType || ""),
    String(payload.source || ""),
    String(payload.submittedAt || ""),
    String(data.name || ""),
    String(data.phone || ""),
    String(data.email || ""),
    String(data.program || ""),
    String(data.planName || ""),
    String(data.planPrice || ""),
    String(data.batch || ""),
    String(data.goal || ""),
    String(data.notes || ""),
    JSON.stringify(data),
    "UNPAID",
  ];

  const formType = String(payload.formType || "").toLowerCase();
  const isLapEntry = isLapSubmission_(payload, data);
  const email = normalizeIdentity_(data.email);
  const phone = normalizeIdentity_(data.phone);

  if (!isLapEntry && (email || phone)) {
    const existingRow = findExistingSubmissionRow_(sheet, formType, email, phone);
    if (existingRow > 0) {
      sheet.getRange(existingRow, 1, 1, row.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }
  } else {
    sheet.appendRow(row);
  }

  if (formType === "trial") {
    saveTrialUser_({
      name: data.name,
      email: data.email,
      phone: data.phone,
      age: data.age,
      interests: data.interests || data.goal || data.batch || "",
      submittedAt: payload.submittedAt || "",
    });
  }

  if (isLapEntry) {
    saveLapRegistration_(payload, data);
  }

  if (formType === "personal_training") {
    savePersonalTrainingLead_(payload, data);
  }
}

function saveLapRegistration_(payload, data) {
  const sheet = getOrCreateSheet_(LAP_REGISTRATIONS_SHEET_NAME, [
    "timestamp",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "startDate",
    "endDate",
    "numberOfDays",
    "lapCharges",
    "shakeCharges",
    "comboPrice",
    "goal",
    "notes",
    "dataJson",
  ]);

  const row = [
    new Date(),
    String(payload.submittedAt || ""),
    String(data.name || ""),
    String(data.phone || ""),
    String(data.email || ""),
    String(data.program || ""),
    String(data.planName || ""),
    String(data.startDate || ""),
    String(data.endDate || ""),
    String(data.numberOfDays || ""),
    String(data.lapCharges || ""),
    String(data.shakeCharges || ""),
    String(data.comboPrice || ""),
    String(data.goal || ""),
    String(data.notes || ""),
    JSON.stringify(data),
  ];

  sheet.appendRow(row);
}

function savePersonalTrainingLead_(payload, data) {
  const sheet = getOrCreateSheet_(PERSONAL_TRAINING_SHEET_NAME, [
    "timestamp",
    "submittedAt",
    "name",
    "phone",
    "email",
    "goal",
    "preferredSlot",
    "notes",
    "planName",
    "planPrice",
    "dataJson",
  ]);

  const row = [
    new Date(),
    String(payload.submittedAt || ""),
    String(data.name || ""),
    String(data.phone || ""),
    String(data.email || ""),
    String(data.goal || ""),
    String(data.preferredSlot || ""),
    String(data.notes || ""),
    String(data.planName || "Personal Training"),
    String(data.planPrice || "8000"),
    JSON.stringify(data),
  ];

  sheet.appendRow(row);
}

function normalizeIdentity_(value) {
  return String(value || "").trim().toLowerCase();
}

function isLapSubmission_(payload, data) {
  const formType = String(payload && payload.formType || "").toLowerCase();
  if (formType !== "weight_loss_program") return false;

  const program = String(data && data.program || "").toLowerCase();
  const planName = String(data && data.planName || "").toLowerCase();
  return program.indexOf("lap") !== -1 || planName.indexOf("lap") !== -1;
}

function findExistingSubmissionRow_(sheet, formType, email, phone) {
  if (sheet.getLastRow() < 2) return 0;

  const rows = sheet.getRange(2, 2, sheet.getLastRow() - 1, 6).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    const rowFormType = String(rows[i][0] || "").trim().toLowerCase();
    const rowPhone = normalizeIdentity_(rows[i][4]);
    const rowEmail = normalizeIdentity_(rows[i][5]);

    if (rowFormType !== formType) continue;

    if (email && rowEmail === email) return i + 2;
    if (phone && rowPhone === phone) return i + 2;
  }

  return 0;
}

function getRegistrations_() {
  const sheet = getOrCreateSheet_(SUBMISSIONS_SHEET_NAME, [
    "timestamp",
    "formType",
    "source",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "planPrice",
    "batch",
    "goal",
    "notes",
    "dataJson",
    "paidStatus",
  ]);

  ensureSubmissionsPaidStatusColumn_(sheet);

  if (sheet.getLastRow() < 2) {
    return [];
  }

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
  const registrations = [];

  data.forEach(function (row, index) {
    var details = {};
    try {
      details = JSON.parse(String(row[13] || "{}"));
    } catch (err) {
      details = {};
    }

    registrations.push({
      rowIndex: index + 2,
      timestamp: new Date(row[0]).toISOString(),
      formType: String(row[1] || ""),
      source: String(row[2] || ""),
      submittedAt: String(row[3] || ""),
      name: String(row[4] || ""),
      phone: String(row[5] || ""),
      email: String(row[6] || ""),
      program: String(row[7] || ""),
      planName: String(row[8] || ""),
      planPrice: String(row[9] || ""),
      batch: String(row[10] || ""),
      goal: String(row[11] || ""),
      notes: String(row[12] || ""),
      paidStatus: String(row[14] || "UNPAID"),
      age: String(details.age || ""),
      currentWeight: String(details.currentWeight || ""),
      targetWeight: String(details.targetWeight || ""),
      gender: String(details.gender || ""),
      strengthLevel: String(details.strengthLevel || ""),
      preferredSlot: String(details.preferredSlot || ""),
      startDate: String(details.startDate || ""),
      endDate: String(details.endDate || ""),
      numberOfDays: String(details.numberOfDays || ""),
      lapCharges: String(details.lapCharges || ""),
      shakeCharges: String(details.shakeCharges || ""),
      comboPrice: String(details.comboPrice || ""),
    });
  });

  return registrations;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== ADMIN AUTHENTICATION ====================
function ensureAdminCredentialsInitialized_() {
  const sheet = getOrCreateSheet_(ADMIN_CREDS_SHEET_NAME, ["username", "password_hash", "salt", "algo"]);

  if (sheet.getLastRow() >= 2) {
    return;
  }

  const defaultUsername = String(getScriptProperty_("ADMIN_DEFAULT_USERNAME") || "admin");
  const defaultPassword = String(getScriptProperty_("ADMIN_DEFAULT_PASSWORD") || "admin123");
  const salt = generateSalt_();
  const hash = createSecureHash_(defaultPassword, salt);

  sheet.appendRow([defaultUsername, hash, salt, "sha256-50000"]);
}

function syncRequestedDefaultAdminCredentials_() {
  // Run only once, then stop overriding credentials on subsequent requests.
  if (getScriptProperty_("ADMIN_DEFAULT_SYNC_DONE") === "1") {
    return;
  }

  setAdminCredentials_("admin", "admin123");
  setScriptProperty_("ADMIN_DEFAULT_SYNC_DONE", "1");
}

function validateAdminCredentials_(username, password) {
  ensureAdminCredentialsInitialized_();
  const sheet = getOrCreateSheet_(ADMIN_CREDS_SHEET_NAME, ["username", "password_hash", "salt", "algo"]);

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();

  for (var i = 0; i < rows.length; i++) {
    const rowUsername = String(rows[i][0] || "");
    if (rowUsername !== String(username || "")) continue;

    const storedHash = String(rows[i][1] || "");
    const storedSalt = String(rows[i][2] || "");
    const algo = String(rows[i][3] || "");

    if (algo === "sha256-50000" && storedSalt) {
      return createSecureHash_(String(password || ""), storedSalt) === storedHash;
    }

    // Legacy migration path: old values might be md5("admin") or prior weak hash.
    const legacyOk = isLegacyHashMatch_(String(password || ""), storedHash);
    if (!legacyOk) return false;

    const newSalt = generateSalt_();
    const newHash = createSecureHash_(String(password || ""), newSalt);
    sheet.getRange(i + 2, 2, 1, 3).setValues([[newHash, newSalt, "sha256-50000"]]);
    return true;
  }

  return false;
}

function setAdminCredentials_(username, password) {
  const normalizedUsername = String(username || "").trim();
  const rawPassword = String(password || "");

  if (!normalizedUsername) {
    throw new Error("Username is required.");
  }

  if (rawPassword.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const sheet = getOrCreateSheet_(ADMIN_CREDS_SHEET_NAME, ["username", "password_hash", "salt", "algo"]);
  const salt = generateSalt_();
  const hash = createSecureHash_(rawPassword, salt);

  if (sheet.getLastRow() < 2) {
    sheet.appendRow([normalizedUsername, hash, salt, "sha256-50000"]);
    return;
  }

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < rows.length; i++) {
    const existingUsername = String(rows[i][0] || "").trim();
    if (existingUsername === normalizedUsername) {
      sheet.getRange(i + 2, 2, 1, 3).setValues([[hash, salt, "sha256-50000"]]);
      return;
    }
  }

  sheet.appendRow([normalizedUsername, hash, salt, "sha256-50000"]);
}

function isLegacyHashMatch_(password, storedHash) {
  if (!storedHash) return false;

  // Match legacy md5 values
  if (storedHash.length === 32) {
    const md5 = digestToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, password));
    if (md5 === storedHash) return true;
  }

  // Match legacy weak numeric hash values
  return createLegacyHash_(password) === storedHash;
}

function createLegacyHash_(str) {
  var hash = 0;
  for (var i = 0; i < str.length; i++) {
    var charCode = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + charCode;
    hash = hash & hash;
  }
  return String(hash);
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
}

function getScriptProperty_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setScriptProperty_(key, value) {
  PropertiesService.getScriptProperties().setProperty(String(key), String(value));
}

function createSecureHash_(password, salt) {
  var value = String(password || "") + ":" + String(salt || "");

  // Iterative SHA-256 stretching for stronger resistance to brute-force attacks.
  for (var i = 0; i < 50000; i++) {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
    value = digestToHex_(digest) + ":" + salt;
  }

  return value.split(":")[0];
}

function digestToHex_(bytes) {
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

// ==================== TRIAL USERS MANAGEMENT ====================
function saveTrialUser_(data) {
  const sheet = getOrCreateSheet_(TRIAL_USERS_SHEET_NAME, [
    "timestamp",
    "name",
    "email",
    "phone",
    "age",
    "interests",
    "submittedAt"
  ]);

  const row = [
    new Date(),
    String(data.name || ""),
    String(data.email || ""),
    String(data.phone || ""),
    String(data.age || ""),
    String(data.interests || ""),
    String(data.submittedAt || "")
  ];

  const email = normalizeIdentity_(data.email);
  const phone = normalizeIdentity_(data.phone);
  const existingRow = findExistingTrialRow_(sheet, email, phone);

  if (existingRow > 0) {
    sheet.getRange(existingRow, 1, 1, row.length).setValues([row]);
  } else {
    sheet.appendRow(row);
  }
}

function findExistingTrialRow_(sheet, email, phone) {
  if (sheet.getLastRow() < 2) return 0;

  const rows = sheet.getRange(2, 3, sheet.getLastRow() - 1, 2).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    const rowEmail = normalizeIdentity_(rows[i][0]);
    const rowPhone = normalizeIdentity_(rows[i][1]);

    if (email && rowEmail === email) return i + 2;
    if (phone && rowPhone === phone) return i + 2;
  }

  return 0;
}

function getTrialUsers_() {
  const sheet = getOrCreateSheet_(TRIAL_USERS_SHEET_NAME, [
    "timestamp",
    "name",
    "email",
    "phone",
    "age",
    "interests",
    "submittedAt"
  ]);

  if (sheet.getLastRow() < 2) {
    return [];
  }

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
  const users = [];

  data.forEach(function (row, index) {
    users.push({
      rowIndex: index + 2,
      timestamp: new Date(row[0]).toISOString(),
      name: String(row[1] || ""),
      email: String(row[2] || ""),
      phone: String(row[3] || ""),
      age: String(row[4] || ""),
      interests: String(row[5] || ""),
      submittedAt: String(row[6] || "")
    });
  });

  return users;
}

function getPaymentUsers_() {
  const sheet = getOrCreateSheet_(SUBMISSIONS_SHEET_NAME, [
    "timestamp",
    "formType",
    "source",
    "submittedAt",
    "name",
    "phone",
    "email",
    "program",
    "planName",
    "planPrice",
    "batch",
    "goal",
    "notes",
    "dataJson",
    "paidStatus",
  ]);

  ensureSubmissionsPaidStatusColumn_(sheet);

  if (sheet.getLastRow() < 2) {
    return [];
  }

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
  const users = [];

  data.forEach(function (row, index) {
    users.push({
      rowIndex: index + 2,
      timestamp: new Date(row[0]).toISOString(),
      formType: String(row[1] || ""),
      source: String(row[2] || ""),
      submittedAt: String(row[3] || ""),
      name: String(row[4] || ""),
      phone: String(row[5] || ""),
      email: String(row[6] || ""),
      program: String(row[7] || ""),
      planName: String(row[8] || ""),
      planPrice: String(row[9] || ""),
      batch: String(row[10] || ""),
      goal: String(row[11] || ""),
      notes: String(row[12] || ""),
      paidStatus: String(row[14] || "UNPAID")
    });
  });

  return users;
}

function getPersonalTrainingUsers_() {
  const sheet = getOrCreateSheet_(PERSONAL_TRAINING_SHEET_NAME, [
    "timestamp",
    "submittedAt",
    "name",
    "phone",
    "email",
    "goal",
    "preferredSlot",
    "notes",
    "planName",
    "planPrice",
    "dataJson",
  ]);

  if (sheet.getLastRow() < 2) {
    return [];
  }

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
  const users = [];

  data.forEach(function (row, index) {
    users.push({
      rowIndex: index + 2,
      timestamp: new Date(row[0]).toISOString(),
      submittedAt: String(row[1] || ""),
      name: String(row[2] || ""),
      phone: String(row[3] || ""),
      email: String(row[4] || ""),
      goal: String(row[5] || ""),
      preferredSlot: String(row[6] || ""),
      notes: String(row[7] || ""),
      planName: String(row[8] || ""),
      planPrice: String(row[9] || ""),
    });
  });

  return users;
}

// ==================== USER DELETION ====================
function deleteUser_(sheetName, rowIndex) {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(sheetName);
  
  if (!sheet) {
    throw new Error("Sheet not found");
  }
  
  if (rowIndex < 2 || rowIndex > sheet.getLastRow()) {
    throw new Error("Invalid row index");
  }
  
  sheet.deleteRow(rowIndex);
}

function updatePaymentStatus_(rowIndex, paidStatus) {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SUBMISSIONS_SHEET_NAME);

  if (!sheet) {
    throw new Error("Submissions sheet not found");
  }

  ensureSubmissionsPaidStatusColumn_(sheet);

  if (rowIndex < 2 || rowIndex > sheet.getLastRow()) {
    throw new Error("Invalid row index");
  }

  const normalized = String(paidStatus || "UNPAID").toUpperCase() === "PAID" ? "PAID" : "UNPAID";
  const paidStatusCol = findHeaderColumn_(sheet, "paidStatus");
  if (!paidStatusCol) {
    throw new Error("paidStatus column missing");
  }

  sheet.getRange(rowIndex, paidStatusCol).setValue(normalized);
}

function ensureSubmissionsPaidStatusColumn_(sheet) {
  if (!sheet || sheet.getLastRow() < 1) return;

  var paidStatusCol = findHeaderColumn_(sheet, "paidStatus");
  if (paidStatusCol) return;

  paidStatusCol = Math.max(1, sheet.getLastColumn()) + 1;
  sheet.getRange(1, paidStatusCol).setValue("paidStatus");

  if (sheet.getLastRow() > 1) {
    var rows = sheet.getLastRow() - 1;
    var values = [];
    for (var i = 0; i < rows; i++) {
      values.push(["UNPAID"]);
    }
    sheet.getRange(2, paidStatusCol, rows, 1).setValues(values);
  }
}

function findHeaderColumn_(sheet, headerName) {
  if (!sheet || sheet.getLastRow() < 1) return 0;
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || "").trim() === headerName) {
      return i + 1;
    }
  }
  return 0;
}

// ==================== TOGGLE SYSTEM ====================
function togglePlanStatus_(planIndex) {
  const cmsData = getCmsData_();
  
  if (!cmsData.pricingPlans || planIndex >= cmsData.pricingPlans.length) {
    throw new Error("Plan not found");
  }
  
  const plan = cmsData.pricingPlans[planIndex];
  plan.inactive = !plan.inactive; // Toggle inactive flag
  
  saveCmsData_(cmsData);
}

function toggleBatchTimingStatus_(batchType, timingIndex) {
  const cmsData = getCmsData_();
  const timings = cmsData.batchTimings[batchType];
  
  if (!timings || timingIndex >= timings.length) {
    throw new Error("Timing not found");
  }
  
  // Store inactive statuses in a separate field
  if (!cmsData.batchTimings.inactiveTimings) {
    cmsData.batchTimings.inactiveTimings = {};
    cmsData.batchTimings.inactiveTimings[batchType] = {};
  }
  
  const key = String(timingIndex);
  cmsData.batchTimings.inactiveTimings[batchType][key] = !cmsData.batchTimings.inactiveTimings[batchType][key];
  
  saveCmsData_(cmsData);
}
// ==================== ADMIN OTP ====================
function ensureAdminUsersInitialized_() {
  const sheet = getOrCreateSheet_(ADMIN_USERS_SHEET_NAME, ["email"]);
  if (sheet.getLastRow() >= 2) return;
  const defaults = ["sayaliwani97@gmail.com", "parin11@gmail.com"];
  defaults.forEach(function (e) { sheet.appendRow([e]); });
}

function ensureAdminOtpsInitialized_() {
  getOrCreateSheet_(ADMIN_OTPS_SHEET_NAME, ["email", "otp_hash", "salt", "expires_at", "used"]);
}

function generateOtp_() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function requestAdminOtp_(email) {
  ensureAdminUsersInitialized_();
  ensureAdminOtpsInitialized_();
  const normalized = String(email || "").trim().toLowerCase();
  const usersSheet = getOrCreateSheet_(ADMIN_USERS_SHEET_NAME, ["email"]);
  const rows = usersSheet.getRange(2, 1, Math.max(usersSheet.getLastRow() - 1, 1), 1).getValues();
  let allowed = false;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || "").trim().toLowerCase() === normalized) { allowed = true; break; }
  }
  if (!allowed) return { ok: false, message: "Email not authorized for admin access." };

  const otp = generateOtp_();
  const salt = generateSalt_();
  const hash = createSecureHash_(otp, salt);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const otpSheet = getOrCreateSheet_(ADMIN_OTPS_SHEET_NAME, ["email", "otp_hash", "salt", "expires_at", "used"]);
  otpSheet.appendRow([normalized, hash, salt, expiresAt, "false"]);

  MailApp.sendEmail({
    to: normalized,
    subject: "Admin Login OTP - Wani's Club Level Up",
    body: "Your one-time password is: " + otp + "\nIt expires in 5 minutes.",
  });

  return { ok: true, message: "OTP sent to " + normalized };
}

function verifyAdminOtp_(email, otp) {
  ensureAdminOtpsInitialized_();
  const normalized = String(email || "").trim().toLowerCase();
  const sheet = getOrCreateSheet_(ADMIN_OTPS_SHEET_NAME, ["email", "otp_hash", "salt", "expires_at", "used"]);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { ok: false, message: "No OTP requested." };
  const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0] || "").trim().toLowerCase() !== normalized) continue;
    if (String(rows[i][4]) === "true") continue;
    const expiresAt = new Date(rows[i][3]);
    if (expiresAt < new Date()) continue;
    const hash = createSecureHash_(String(otp || ""), String(rows[i][2]));
    if (hash !== String(rows[i][1])) continue;
    sheet.getRange(i + 2, 5).setValue("true");
    return { ok: true, message: "OTP verified." };
  }
  return { ok: false, message: "Invalid or expired OTP." };
}
function addAdminUser_(email) {
  if (!email) return { ok: false, message: "Email required." };
  ensureAdminUsersInitialized_();
  const sheet = getOrCreateSheet_(ADMIN_USERS_SHEET_NAME, ["email"]);
  const rows = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || "").trim().toLowerCase() === email) {
      return { ok: true, message: "Admin already exists." };
    }
  }
  sheet.appendRow([email]);
  return { ok: true, message: "Admin added." };
}

// ==================== 2027 MODULE SCHEMA + PRICING MASTER ====================
// Non-destructive migration: creates missing sheets/headers, never deletes data.
function ensureDatabaseMigrated2027_() {
  const schemas = {
    [SETTINGS_SHEET_NAME]: ["setting_key", "setting_value", "description", "updated_at", "updated_by"],
    [MEMBERS_SHEET_NAME]: ["member_id", "full_name", "mobile", "email", "joining_date", "fitness_goal", "member_status", "digital_portal_enabled", "email_verified", "email_notifications_enabled", "created_at", "updated_at"],
    [PACKAGES_SHEET_NAME]: ["package_id", "package_name", "package_type", "duration_value", "duration_unit", "total_shakes", "shake_validity", "regular_price", "final_price", "workout_amount", "nutrition_amount", "discount", "effective_from", "active", "display_order", "featured"],
    [WORKOUT_MEMBERSHIPS_SHEET_NAME]: ["membership_id", "member_id", "package_id", "combo_id", "start_date", "expiry_date", "original_fee", "discount", "final_fee", "payment_status", "membership_status", "pricing_snapshot", "created_at"],
    [NUTRITION_SUBSCRIPTIONS_SHEET_NAME]: ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"],
    [COMBO_SUBSCRIPTIONS_SHEET_NAME]: ["combo_id", "member_id", "package_id", "workout_membership_id", "nutrition_subscription_id", "regular_workout_amount", "workout_discount", "final_workout_amount", "nutrition_amount", "final_combo_amount", "payment_id", "created_at"],
    [SHAKE_REQUESTS_SHEET_NAME]: ["request_id", "member_id", "subscription_id", "requested_quantity", "requested_at", "request_status", "request_source", "approved_by", "approved_at", "rejection_reason", "rejected_at", "transaction_id", "idempotency_key"],
    [SHAKE_TRANSACTIONS_SHEET_NAME]: ["transaction_id", "request_id", "member_id", "subscription_id", "transaction_type", "quantity", "previous_balance", "updated_balance", "transaction_date", "transaction_time", "approved_by", "reversal_reference", "reversal_reason"],
    [PAYMENTS_SHEET_NAME]: ["payment_id", "member_id", "invoice_id", "purchase_type", "purchase_reference", "amount_due", "amount_paid", "payment_method", "payment_reference", "payment_date", "payment_status", "recorded_by", "created_at"],
    [INVOICES_SHEET_NAME]: ["invoice_id", "invoice_number", "member_id", "invoice_date", "due_date", "subtotal", "discount", "late_fee", "tax", "total_amount", "paid_amount", "outstanding_amount", "invoice_status", "receipt_url"],
    [INVOICE_ITEMS_SHEET_NAME]: ["item_id", "invoice_id", "item_description", "income_category", "quantity", "unit_price", "discount", "net_amount"],
    [ACCOUNTING_LEDGER_SHEET_NAME]: ["ledger_id", "transaction_date", "transaction_type", "transaction_reference", "account_code", "category", "description", "debit", "credit", "payment_method", "member_id", "recorded_by", "created_at"],
    [ACCOUNTS_MASTER_SHEET_NAME]: ["account_code", "account_name", "account_type", "opening_balance", "active"],
    [EXPENSES_SHEET_NAME]: ["expense_id", "expense_date", "expense_category", "vendor_name", "description", "amount", "payment_method", "payment_reference", "receipt_attachment_url", "recorded_by", "status"],
    [EMAIL_TEMPLATES_SHEET_NAME]: ["template_id", "template_name", "subject", "html_body", "plain_text_body", "enabled", "updated_at"],
    [EMAIL_QUEUE_SHEET_NAME]: ["queue_id", "member_id", "recipient_email", "template_id", "related_entity_id", "payload", "scheduled_at", "status", "retry_count", "idempotency_key"],
    [EMAIL_LOGS_SHEET_NAME]: ["email_id", "queue_id", "recipient_email", "template_name", "sent_at", "delivery_status", "error_message", "related_entity_id"],
    [AUTH_OTP_SHEET_NAME]: ["otp_request_id", "member_id", "email", "otp_hash", "created_at", "expires_at", "failed_attempts", "used_at", "status"],
    [USER_SESSIONS_SHEET_NAME]: ["session_id", "member_id", "session_token_hash", "created_at", "expires_at", "last_activity", "revoked_at", "status"],
    [POLICY_ACCEPTANCE_SHEET_NAME]: ["acceptance_id", "member_id", "policy_type", "policy_version", "accepted_at"],
    [AUDIT_LOGS_SHEET_NAME]: ["audit_id", "actor_id", "actor_role", "action", "entity_type", "entity_id", "previous_value", "new_value", "reason", "created_at"],
  };

  const ss = getSpreadsheet_();
  Object.keys(schemas).forEach(function (name) {
    const headers = schemas[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      // Ensure any missing headers are appended to the right without disturbing existing data.
      const existing = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(String);
      const missing = headers.filter(function (h) { return existing.indexOf(h) === -1; });
      if (missing.length > 0) {
        sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
      }
    }
  });

  seedDefaultSettings2027_();
  seedPackagesMaster2027_();
  ensureSupportSheets_();
  ensureCmsKeys2027_();
}

function seedDefaultSettings2027_() {
  const sheet = getOrCreateSheet_(SETTINGS_SHEET_NAME, ["setting_key", "setting_value", "description", "updated_at", "updated_by"]);
  const existing = sheet.getLastRow() >= 2
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0] || ""); })
    : [];
  const defaults = [
    ["timezone", "Asia/Kolkata", "Business timezone"],
    ["currency", "INR", "Currency code"],
    ["late_fee_grace_days", "5", "Days before late fee applies"],
    ["late_fee_day6_to_10", "200", "Late fee from day 6 to 10"],
    ["late_fee_day11_plus", "500", "Late fee from day 11 onwards"],
    ["member_portal_enabled", "false", "Enable optional member portal"],
    ["member_self_activation_enabled", "false", "Allow members to self-activate portal"],
    ["digital_shake_requests_enabled", "false", "Allow member-initiated shake requests"],
    ["physical_shake_cards_enabled", "true", "Allow printable physical shake cards"],
    ["email_otp_enabled", "false", "Enable passwordless email OTP for members"],
    ["notification_test_mode", "true", "When true, suppress real customer notifications"],
  ];
  const now = new Date();
  defaults.forEach(function (row) {
    if (existing.indexOf(row[0]) === -1) {
      sheet.appendRow([row[0], row[1], row[2], now, "system"]);
    }
  });
}

function getPackagesMaster2027_() {
  const defaultDate = "2027-01-01";
  return [
    // Studio Group Training
    { id: "ST_15D", name: "15 Days Studio Group", type: "studio_group", dv: 15, du: "day", shakes: 0, sv: 0, reg: 2000, fin: 2000, wa: 2000, na: 0, disc: 0, order: 10, featured: false },
    { id: "ST_M", name: "Monthly Studio Group", type: "studio_group", dv: 1, du: "month", shakes: 0, sv: 0, reg: 3000, fin: 3000, wa: 3000, na: 0, disc: 0, order: 11, featured: false },
    { id: "ST_Q", name: "Quarterly Studio Group", type: "studio_group", dv: 3, du: "month", shakes: 0, sv: 0, reg: 9000, fin: 7500, wa: 7500, na: 0, disc: 1500, order: 12, featured: false },
    { id: "ST_H", name: "Half-Yearly Studio Group", type: "studio_group", dv: 6, du: "month", shakes: 0, sv: 0, reg: 18000, fin: 14000, wa: 14000, na: 0, disc: 4000, order: 13, featured: true },
    // Online Group Training
    { id: "ON_M", name: "Monthly Online Group", type: "online_group", dv: 1, du: "month", shakes: 0, sv: 0, reg: 2500, fin: 2500, wa: 2500, na: 0, disc: 0, order: 20, featured: false },
    { id: "ON_Q", name: "Quarterly Online Group", type: "online_group", dv: 3, du: "month", shakes: 0, sv: 0, reg: 7500, fin: 6000, wa: 6000, na: 0, disc: 1500, order: 21, featured: false },
    { id: "ON_H", name: "Half-Yearly Online Group", type: "online_group", dv: 6, du: "month", shakes: 0, sv: 0, reg: 15000, fin: 10000, wa: 10000, na: 0, disc: 5000, order: 22, featured: true },
    // Personal Training (fixed price, excluded from combos)
    { id: "PT_STUDIO", name: "Studio Personal Training", type: "studio_personal", dv: 1, du: "month", shakes: 0, sv: 0, reg: 10000, fin: 10000, wa: 10000, na: 0, disc: 0, order: 30, featured: false },
    { id: "PT_ONLINE", name: "Online Personal Training", type: "online_personal", dv: 1, du: "month", shakes: 0, sv: 0, reg: 7500, fin: 7500, wa: 7500, na: 0, disc: 0, order: 31, featured: false },
    // Protein Shake Subscriptions
    { id: "SH_1", name: "Single Shake", type: "nutrition", dv: 1, du: "day", shakes: 1, sv: 1, reg: 300, fin: 300, wa: 0, na: 300, disc: 0, order: 40, featured: false },
    { id: "SH_25", name: "25 Shakes", type: "nutrition", dv: 35, du: "day", shakes: 25, sv: 35, reg: 7500, fin: 6500, wa: 0, na: 6500, disc: 1000, order: 41, featured: false },
    { id: "SH_30", name: "30 Shakes", type: "nutrition", dv: 40, du: "day", shakes: 30, sv: 40, reg: 9000, fin: 7500, wa: 0, na: 7500, disc: 1500, order: 42, featured: true },
    // Fitness + Nutrition Combos (Studio Group only)
    { id: "COMBO_M25", name: "1 Month Workout + 25 Shakes", type: "combo", dv: 1, du: "month", shakes: 25, sv: 35, reg: 9500, fin: 9000, wa: 2500, na: 6500, disc: 500, order: 50, featured: false },
    { id: "COMBO_M30", name: "1 Month Workout + 30 Shakes", type: "combo", dv: 1, du: "month", shakes: 30, sv: 40, reg: 10500, fin: 9500, wa: 2000, na: 7500, disc: 1000, order: 51, featured: false },
    { id: "COMBO_Q75", name: "3 Month Workout + 75 Shakes", type: "combo", dv: 3, du: "month", shakes: 75, sv: 90, reg: 27000, fin: 25000, wa: 5500, na: 19500, disc: 2000, order: 52, featured: false },
    { id: "COMBO_Q90", name: "3 Month Workout + 90 Shakes", type: "combo", dv: 3, du: "month", shakes: 90, sv: 90, reg: 30000, fin: 27500, wa: 5000, na: 22500, disc: 2500, order: 53, featured: true },
  ].map(function (p) {
    return [p.id, p.name, p.type, p.dv, p.du, p.shakes, p.sv, p.reg, p.fin, p.wa, p.na, p.disc, defaultDate, "true", p.order, p.featured ? "true" : "false"];
  });
}

function seedPackagesMaster2027_() {
  const sheet = getOrCreateSheet_(PACKAGES_SHEET_NAME, ["package_id", "package_name", "package_type", "duration_value", "duration_unit", "total_shakes", "shake_validity", "regular_price", "final_price", "workout_amount", "nutrition_amount", "discount", "effective_from", "active", "display_order", "featured"]);
  if (sheet.getLastRow() >= 2) return; // Never overwrite existing pricing configuration.
  const rows = getPackagesMaster2027_();
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

// Run this manually once from the Apps Script editor to apply the 2027 migration.
function run2027Setup() {
  ensureDatabaseMigrated2027_();
  return "2027 database migration complete.";
}

// ==================== 2027 PURCHASE SERVICE ====================
var IDEMPOTENCY_SHEET_NAME = "Idempotency_Keys";

function istNow_() {
  return Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
}

function ymdNowIst_() {
  return Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd");
}

function parseYmd_(s) {
  const str = String(s || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function formatYmd_(d) {
  return Utilities.formatDate(d, "Asia/Kolkata", "yyyy-MM-dd");
}

function addDays_(d, days) {
  const out = new Date(d.getTime());
  out.setDate(out.getDate() + days);
  return out;
}

function addMonthsClamped_(d, months) {
  const y = d.getFullYear();
  const m = d.getMonth() + months;
  const day = d.getDate();
  const lastDay = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(day, lastDay));
}

function computeWorkoutExpiryYmd_(startYmd, durationValue, durationUnit) {
  const start = parseYmd_(startYmd);
  const dv = Number(durationValue) || 1;
  if (String(durationUnit) === "day") {
    return formatYmd_(addDays_(start, dv - 1));
  }
  const end = addMonthsClamped_(start, dv);
  return formatYmd_(addDays_(end, -1));
}

function computeNutritionExpiryYmd_(startYmd, pkg) {
  const start = parseYmd_(startYmd);
  const validity = Number(pkg.shake_validity) || 0;
  const dv = Number(pkg.duration_value) || 0;
  if (pkg.package_type === "combo" && dv >= 3 && String(pkg.duration_unit) === "month") {
    return formatYmd_(addDays_(addMonthsClamped_(start, dv), -1));
  }
  const days = validity > 0 ? validity : Math.max(dv, 1);
  return formatYmd_(addDays_(start, days - 1));
}

function padNumber_(n, width) {
  let s = String(n);
  while (s.length < width) s = "0" + s;
  return s;
}

function nextSequentialId_(sheet, idColumnIndex, prefix, width) {
  const lastRow = sheet.getLastRow();
  let maxNum = 0;
  if (lastRow >= 2) {
    const values = sheet.getRange(2, idColumnIndex, lastRow - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      const val = String(values[i][0] || "");
      const match = /(\d+)$/.exec(val);
      if (match) {
        const n = Number(match[1]);
        if (n > maxNum) maxNum = n;
      }
    }
  }
  return prefix + padNumber_(maxNum + 1, width);
}

function getPackageById_(packageId) {
  const sheet = getOrCreateSheet_(PACKAGES_SHEET_NAME, ["package_id", "package_name", "package_type", "duration_value", "duration_unit", "total_shakes", "shake_validity", "regular_price", "final_price", "workout_amount", "nutrition_amount", "discount", "effective_from", "active", "display_order", "featured"]);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    const obj = {};
    for (var c = 0; c < headers.length; c++) obj[headers[c]] = rows[i][c];
    if (String(obj.package_id) === String(packageId)) return obj;
  }
  return null;
}

function getAllPackages_() {
  const sheet = getOrCreateSheet_(PACKAGES_SHEET_NAME, ["package_id", "package_name", "package_type", "duration_value", "duration_unit", "total_shakes", "shake_validity", "regular_price", "final_price", "workout_amount", "nutrition_amount", "discount", "effective_from", "active", "display_order", "featured"]);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return rows.map(function (row) {
    const obj = {};
    for (var c = 0; c < headers.length; c++) obj[headers[c]] = row[c];
    return obj;
  });
}

function normalizeEmail_(v) { return String(v || "").trim().toLowerCase(); }
function normalizeMobile_(v) { return String(v || "").replace(/[^\d]/g, ""); }

function upsertMember_(payload) {
  ensureDatabaseMigrated2027_();
  const sheet = getOrCreateSheet_(MEMBERS_SHEET_NAME, ["member_id", "full_name", "mobile", "email", "joining_date", "fitness_goal", "member_status", "digital_portal_enabled", "email_verified", "email_notifications_enabled", "created_at", "updated_at"]);
  const fullName = String(payload.fullName || payload.name || "").trim();
  const email = normalizeEmail_(payload.email);
  const mobile = normalizeMobile_(payload.mobile || payload.phone);
  const goal = String(payload.fitnessGoal || payload.goal || "General Fitness").trim();
  const now = istNow_();
  const today = ymdNowIst_();

  if (!fullName) throw new Error("Member name is required.");
  if (!email && !mobile) throw new Error("Member email or mobile is required.");

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const rows = sheet.getRange(2, 1, lastRow - 1, 12).getValues();
    for (var i = 0; i < rows.length; i++) {
      const rowEmail = normalizeEmail_(rows[i][3]);
      const rowMobile = normalizeMobile_(rows[i][2]);
      const match = (email && rowEmail === email) || (mobile && rowMobile === mobile);
      if (match) {
        const memberId = String(rows[i][0]);
        // Non-destructive refresh of basic profile fields.
        sheet.getRange(i + 2, 2).setValue(fullName || rows[i][1]);
        if (goal) sheet.getRange(i + 2, 6).setValue(goal);
        sheet.getRange(i + 2, 12).setValue(now);
        return { memberId: memberId, created: false };
      }
    }
  }

  const memberId = nextSequentialId_(sheet, 1, "LU-MEM-", 5);
  sheet.appendRow([memberId, fullName, mobile, email, today, goal, "Active", "false", "false", "true", now, now]);
  return { memberId: memberId, created: true };
}

function pricingSnapshotJson_(pkg) {
  return JSON.stringify({
    package_id: pkg.package_id,
    package_name: pkg.package_name,
    package_type: pkg.package_type,
    duration_value: Number(pkg.duration_value),
    duration_unit: pkg.duration_unit,
    total_shakes: Number(pkg.total_shakes),
    shake_validity: Number(pkg.shake_validity),
    regular_price: Number(pkg.regular_price),
    final_price: Number(pkg.final_price),
    workout_amount: Number(pkg.workout_amount),
    nutrition_amount: Number(pkg.nutrition_amount),
    discount: Number(pkg.discount),
    snapshot_at: istNow_(),
  });
}

function nextCardNumber_() {
  const sheet = getOrCreateSheet_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"]);
  const lastRow = sheet.getLastRow();
  let maxNum = 0;
  if (lastRow >= 2) {
    const values = sheet.getRange(2, 5, lastRow - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      const match = /(\d+)$/.exec(String(values[i][0] || ""));
      if (match) { const n = Number(match[1]); if (n > maxNum) maxNum = n; }
    }
  }
  const year = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy");
  return "LU-SHK-" + year + "-" + padNumber_(maxNum + 1, 6);
}

function nextInvoiceNumber_() {
  const sheet = getOrCreateSheet_(INVOICES_SHEET_NAME, ["invoice_id", "invoice_number", "member_id", "invoice_date", "due_date", "subtotal", "discount", "late_fee", "tax", "total_amount", "paid_amount", "outstanding_amount", "invoice_status", "receipt_url"]);
  const lastRow = sheet.getLastRow();
  let maxNum = 0;
  if (lastRow >= 2) {
    const values = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      const match = /(\d+)$/.exec(String(values[i][0] || ""));
      if (match) { const n = Number(match[1]); if (n > maxNum) maxNum = n; }
    }
  }
  const year = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy");
  return "LU-INV-" + year + "-" + padNumber_(maxNum + 1, 6);
}

function findIdempotentResult_(key) {
  if (!key) return null;
  const sheet = getOrCreateSheet_(IDEMPOTENCY_SHEET_NAME, ["idempotency_key", "result_json", "created_at"]);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === String(key)) {
      try { return JSON.parse(String(rows[i][1])); } catch (e) { return null; }
    }
  }
  return null;
}

function saveIdempotentResult_(key, result) {
  if (!key) return;
  const sheet = getOrCreateSheet_(IDEMPOTENCY_SHEET_NAME, ["idempotency_key", "result_json", "created_at"]);
  sheet.appendRow([String(key), JSON.stringify(result), istNow_()]);
}

function createInvoiceWithItems_(memberId, items, discountAmount, totalAmount) {
  const invoicesSheet = getOrCreateSheet_(INVOICES_SHEET_NAME, ["invoice_id", "invoice_number", "member_id", "invoice_date", "due_date", "subtotal", "discount", "late_fee", "tax", "total_amount", "paid_amount", "outstanding_amount", "invoice_status", "receipt_url"]);
  const itemsSheet = getOrCreateSheet_(INVOICE_ITEMS_SHEET_NAME, ["item_id", "invoice_id", "item_description", "income_category", "quantity", "unit_price", "discount", "net_amount"]);
  const invoiceId = nextSequentialId_(invoicesSheet, 1, "INV-", 6);
  const invoiceNumber = nextInvoiceNumber_();
  const today = ymdNowIst_();
  const subtotal = items.reduce(function (s, it) { return s + Number(it.unitPrice || 0) * Number(it.quantity || 1); }, 0);
  const discount = Number(discountAmount) || 0;
  const total = Number(totalAmount);
  invoicesSheet.appendRow([invoiceId, invoiceNumber, memberId, today, today, subtotal, discount, 0, 0, total, 0, total, "Pending", ""]);

  let maxItem = itemsSheet.getLastRow() >= 2 ? itemsSheet.getLastRow() - 1 : 0;
  items.forEach(function (it) {
    maxItem += 1;
    const itemId = "ITM-" + padNumber_(maxItem, 6);
    itemsSheet.appendRow([itemId, invoiceId, it.description, it.category, it.quantity || 1, Number(it.unitPrice || 0), Number(it.discount || 0), Number(it.netAmount != null ? it.netAmount : (Number(it.unitPrice || 0) * Number(it.quantity || 1) - Number(it.discount || 0)))]);
  });

  return { invoiceId: invoiceId, invoiceNumber: invoiceNumber, totalAmount: total };
}

function createWorkoutMembershipRecord_(memberId, pkg, startYmd, comboId) {
  const sheet = getOrCreateSheet_(WORKOUT_MEMBERSHIPS_SHEET_NAME, ["membership_id", "member_id", "package_id", "combo_id", "start_date", "expiry_date", "original_fee", "discount", "final_fee", "payment_status", "membership_status", "pricing_snapshot", "created_at"]);
  const membershipId = nextSequentialId_(sheet, 1, "LU-WM-", 6);
  const expiryYmd = computeWorkoutExpiryYmd_(startYmd, pkg.duration_value, pkg.duration_unit);
  const originalFee = Number(pkg.regular_price || pkg.final_price || 0);
  const finalFee = Number(pkg.final_price || 0);
  const discount = Number(pkg.discount || Math.max(originalFee - finalFee, 0));
  sheet.appendRow([membershipId, memberId, pkg.package_id, comboId || "", startYmd, expiryYmd, originalFee, discount, finalFee, "Pending", "Pending Payment", pricingSnapshotJson_(pkg), istNow_()]);
  return { membershipId: membershipId, startDate: startYmd, expiryDate: expiryYmd, finalFee: finalFee };
}

function createNutritionSubscriptionRecord_(memberId, pkg, startYmd, comboId) {
  const sheet = getOrCreateSheet_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"]);
  const subscriptionId = nextSequentialId_(sheet, 1, "LU-NS-", 6);
  const cardNumber = nextCardNumber_();
  const expiryYmd = computeNutritionExpiryYmd_(startYmd, pkg);
  const totalShakes = Number(pkg.total_shakes || 0);
  const amount = Number(pkg.nutrition_amount != null && Number(pkg.nutrition_amount) > 0 ? pkg.nutrition_amount : pkg.final_price || 0);
  sheet.appendRow([subscriptionId, memberId, pkg.package_id, comboId || "", cardNumber, "DIGITAL", startYmd, expiryYmd, totalShakes, 0, totalShakes, amount, "Pending", "Pending Payment", istNow_()]);
  return { subscriptionId: subscriptionId, cardNumber: cardNumber, startDate: startYmd, expiryDate: expiryYmd, totalShakes: totalShakes, amount: amount };
}

function createWorkoutPurchase_(payload) {
  ensureDatabaseMigrated2027_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const pkg = getPackageById_(payload.packageId || payload.package_id);
    if (!pkg) return { ok: false, message: "Package not found." };
    if (["combo", "nutrition"].indexOf(String(pkg.package_type)) !== -1) return { ok: false, message: "Selected package is not a workout membership." };

    const member = upsertMember_(payload.member || payload);
    const startYmd = String(payload.startDate || ymdNowIst_());
    const membership = createWorkoutMembershipRecord_(member.memberId, pkg, startYmd, "");
    const invoice = createInvoiceWithItems_(member.memberId, [
      { description: pkg.package_name, category: "Workout", quantity: 1, unitPrice: Number(pkg.regular_price || pkg.final_price), discount: Number(pkg.discount || 0), netAmount: Number(pkg.final_price) },
    ], Number(pkg.discount || 0), Number(pkg.final_price));

    const result = { memberId: member.memberId, membershipId: membership.membershipId, startDate: membership.startDate, expiryDate: membership.expiryDate, amount: membership.finalFee, invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber };
    saveIdempotentResult_(idemKey, result);
    return Object.assign({ ok: true }, result);
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function createNutritionPurchase_(payload) {
  ensureDatabaseMigrated2027_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const pkg = getPackageById_(payload.packageId || payload.package_id);
    if (!pkg) return { ok: false, message: "Package not found." };
    if (String(pkg.package_type) !== "nutrition") return { ok: false, message: "Selected package is not a nutrition package." };

    const member = upsertMember_(payload.member || payload);
    const startYmd = String(payload.startDate || ymdNowIst_());
    const sub = createNutritionSubscriptionRecord_(member.memberId, pkg, startYmd, "");
    const invoice = createInvoiceWithItems_(member.memberId, [
      { description: pkg.package_name, category: "Nutrition", quantity: 1, unitPrice: Number(pkg.regular_price || pkg.final_price), discount: Number(pkg.discount || 0), netAmount: Number(pkg.final_price) },
    ], Number(pkg.discount || 0), Number(pkg.final_price));

    const result = { memberId: member.memberId, subscriptionId: sub.subscriptionId, cardNumber: sub.cardNumber, startDate: sub.startDate, expiryDate: sub.expiryDate, totalShakes: sub.totalShakes, amount: sub.amount, invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber };
    saveIdempotentResult_(idemKey, result);
    return Object.assign({ ok: true }, result);
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function createComboPurchase_(payload) {
  ensureDatabaseMigrated2027_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const pkg = getPackageById_(payload.packageId || payload.package_id);
    if (!pkg) return { ok: false, message: "Package not found." };
    if (String(pkg.package_type) !== "combo") return { ok: false, message: "Selected package is not a combo package." };

    const member = upsertMember_(payload.member || payload);
    const startYmd = String(payload.startDate || ymdNowIst_());

    const combosSheet = getOrCreateSheet_(COMBO_SUBSCRIPTIONS_SHEET_NAME, ["combo_id", "member_id", "package_id", "workout_membership_id", "nutrition_subscription_id", "regular_workout_amount", "workout_discount", "final_workout_amount", "nutrition_amount", "final_combo_amount", "payment_id", "created_at"]);
    const comboId = nextSequentialId_(combosSheet, 1, "LU-CMB-", 6);

    // Build component packages so each component stores its own pricing snapshot.
    const workoutPkg = {
      package_id: pkg.package_id + "-WORKOUT",
      package_name: pkg.package_name + " (Workout)",
      package_type: "combo_workout",
      duration_value: pkg.duration_value,
      duration_unit: pkg.duration_unit,
      total_shakes: 0,
      shake_validity: 0,
      regular_price: Number(pkg.workout_amount) + Number(pkg.discount), // effective workout + discount allocated to workout
      final_price: Number(pkg.workout_amount),
      workout_amount: Number(pkg.workout_amount),
      nutrition_amount: 0,
      discount: Number(pkg.discount),
    };
    const nutritionPkg = {
      package_id: pkg.package_id + "-SHAKE",
      package_name: pkg.package_name + " (Shakes)",
      package_type: "combo_nutrition",
      duration_value: pkg.duration_value,
      duration_unit: pkg.duration_unit,
      total_shakes: pkg.total_shakes,
      shake_validity: pkg.shake_validity,
      regular_price: Number(pkg.nutrition_amount),
      final_price: Number(pkg.nutrition_amount),
      workout_amount: 0,
      nutrition_amount: Number(pkg.nutrition_amount),
      discount: 0,
    };

    const membership = createWorkoutMembershipRecord_(member.memberId, workoutPkg, startYmd, comboId);
    const sub = createNutritionSubscriptionRecord_(member.memberId, nutritionPkg, startYmd, comboId);

    combosSheet.appendRow([
      comboId, member.memberId, pkg.package_id, membership.membershipId, sub.subscriptionId,
      Number(pkg.workout_amount) + Number(pkg.discount), Number(pkg.discount), Number(pkg.workout_amount),
      Number(pkg.nutrition_amount), Number(pkg.final_price), "", istNow_(),
    ]);

    // Consolidated invoice with separate workout and nutrition line items.
    const invoice = createInvoiceWithItems_(member.memberId, [
      { description: pkg.package_name + " - Workout", category: "Workout", quantity: 1, unitPrice: Number(pkg.workout_amount) + Number(pkg.discount), discount: Number(pkg.discount), netAmount: Number(pkg.workout_amount) },
      { description: pkg.package_name + " - Nutrition", category: "Nutrition", quantity: 1, unitPrice: Number(pkg.nutrition_amount), discount: 0, netAmount: Number(pkg.nutrition_amount) },
    ], Number(pkg.discount || 0), Number(pkg.final_price));

    const result = {
      memberId: member.memberId, comboId: comboId, membershipId: membership.membershipId, subscriptionId: sub.subscriptionId,
      cardNumber: sub.cardNumber, startDate: startYmd, workoutExpiryDate: membership.expiryDate,
      nutritionExpiryDate: sub.expiryDate, totalShakes: sub.totalShakes, comboAmount: Number(pkg.final_price),
      invoiceId: invoice.invoiceId, invoiceNumber: invoice.invoiceNumber,
    };
    saveIdempotentResult_(idemKey, result);
    return Object.assign({ ok: true }, result);
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 2027 TABLE HELPERS ====================
function getTable_(name) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 1) return { sheet: sheet, headers: [], rows: [] };
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const lastRow = sheet.getLastRow();
  const rows = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];
  return { sheet: sheet, headers: headers, rows: rows };
}

function rowToObj_(headers, row) {
  const obj = {};
  for (var i = 0; i < headers.length; i++) obj[headers[i]] = row[i];
  return obj;
}

function colIndex_(headers, name) { return headers.indexOf(name); }

function findRowByField_(table, field, value) {
  const idx = colIndex_(table.headers, field);
  if (idx === -1) return -1;
  for (var i = 0; i < table.rows.length; i++) {
    if (String(table.rows[i][idx]) === String(value)) return i;
  }
  return -1;
}

function findMemberById_(memberId) {
  const t = getTable_(MEMBERS_SHEET_NAME);
  const i = findRowByField_(t, "member_id", memberId);
  return i === -1 ? null : rowToObj_(t.headers, t.rows[i]);
}

function findMemberByEmail_(email) {
  const t = getTable_(MEMBERS_SHEET_NAME);
  const norm = normalizeEmail_(email);
  for (var i = 0; i < t.rows.length; i++) {
    if (normalizeEmail_(t.rows[i][colIndex_(t.headers, "email")]) === norm) return rowToObj_(t.headers, t.rows[i]);
  }
  return null;
}

function appendAuditLog_(actorId, actorRole, action, entityType, entityId, previousValue, newValue, reason) {
  const sheet = getOrCreateSheet_(AUDIT_LOGS_SHEET_NAME, ["audit_id", "actor_id", "actor_role", "action", "entity_type", "entity_id", "previous_value", "new_value", "reason", "created_at"]);
  const auditId = nextSequentialId_(sheet, 1, "AUD-", 7);
  sheet.appendRow([auditId, actorId || "system", actorRole || "system", action, entityType, entityId, previousValue || "", newValue || "", reason || "", istNow_()]);
}

// ==================== SHAKE SUBSCRIPTION / REDEMPTION ====================
function getSubscriptionById_(subscriptionId) {
  const t = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
  const i = findRowByField_(t, "subscription_id", subscriptionId);
  if (i === -1) return null;
  const obj = rowToObj_(t.headers, t.rows[i]);
  obj._rowIndex = i;
  return obj;
}

function subscriptionIsRedeemable_(sub, todayYmd) {
  if (!sub) return { ok: false, message: "Subscription not found." };
  if (String(sub.payment_status) !== "Paid") return { ok: false, message: "Subscription is not paid." };
  if (["Active", "Low Balance"].indexOf(String(sub.subscription_status)) === -1) return { ok: false, message: "Subscription is not active." };
  if (String(sub.expiry_date) < todayYmd) return { ok: false, message: "Subscription has expired." };
  if (Number(sub.remaining_shakes) <= 0) return { ok: false, message: "No shakes remaining." };
  return { ok: true };
}

function createShakeRequest_(payload) {
  ensureDatabaseMigrated2027_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const qty = Math.max(1, Number(payload.quantity || 1));
    const sub = getSubscriptionById_(payload.subscriptionId || payload.subscription_id);
    const today = ymdNowIst_();
    const valid = subscriptionIsRedeemable_(sub, today);
    if (!valid.ok) return { ok: false, message: valid.message };
    if (Number(sub.remaining_shakes) < qty) return { ok: false, message: "Insufficient shake balance." };
    if (payload.memberId && String(payload.memberId) !== String(sub.member_id)) return { ok: false, message: "Subscription does not belong to member." };

    const reqSheet = getOrCreateSheet_(SHAKE_REQUESTS_SHEET_NAME, ["request_id", "member_id", "subscription_id", "requested_quantity", "requested_at", "request_status", "request_source", "approved_by", "approved_at", "rejection_reason", "rejected_at", "transaction_id", "idempotency_key"]);
    const t = getTable_(SHAKE_REQUESTS_SHEET_NAME);
    const subCol = colIndex_(t.headers, "subscription_id");
    const statusCol = colIndex_(t.headers, "request_status");
    for (var i = 0; i < t.rows.length; i++) {
      if (String(t.rows[i][subCol]) === String(sub.subscription_id) && String(t.rows[i][statusCol]) === "PENDING") {
        return { ok: false, message: "A pending shake request already exists for this subscription." };
      }
    }
    const requestId = nextSequentialId_(reqSheet, 1, "LU-SRQ-", 6);
    reqSheet.appendRow([requestId, sub.member_id, sub.subscription_id, qty, istNow_(), "PENDING", String(payload.source || "MEMBER"), "", "", "", "", "", idemKey]);

    const result = { requestId: requestId, subscriptionId: sub.subscription_id, quantity: qty, status: "PENDING" };
    saveIdempotentResult_(idemKey, result);
    return Object.assign({ ok: true, message: "Shake request submitted. Awaiting approval." }, result);
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function cancelShakeRequest_(requestId, memberId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const reqSheet = getOrCreateSheet_(SHAKE_REQUESTS_SHEET_NAME, ["request_id", "member_id", "subscription_id", "requested_quantity", "requested_at", "request_status", "request_source", "approved_by", "approved_at", "rejection_reason", "rejected_at", "transaction_id", "idempotency_key"]);
    const t = getTable_(SHAKE_REQUESTS_SHEET_NAME);
    const i = findRowByField_(t, "request_id", requestId);
    if (i === -1) return { ok: false, message: "Request not found." };
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (memberId && String(obj.member_id) !== String(memberId)) return { ok: false, message: "Not authorized." };
    if (String(obj.request_status) !== "PENDING") return { ok: false, message: "Only pending requests can be cancelled." };
    reqSheet.getRange(i + 2, colIndex_(t.headers, "request_status") + 1).setValue("CANCELLED");
    return { ok: true, message: "Request cancelled." };
  } finally {
    lock.releaseLock();
  }
}

function approveShakeRequest_(requestId, approvedBy) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const reqSheet = getOrCreateSheet_(SHAKE_REQUESTS_SHEET_NAME, ["request_id", "member_id", "subscription_id", "requested_quantity", "requested_at", "request_status", "request_source", "approved_by", "approved_at", "rejection_reason", "rejected_at", "transaction_id", "idempotency_key"]);
    const t = getTable_(SHAKE_REQUESTS_SHEET_NAME);
    const i = findRowByField_(t, "request_id", requestId);
    if (i === -1) return { ok: false, message: "Request not found." };
    const req = rowToObj_(t.headers, t.rows[i]);
    if (String(req.request_status) !== "PENDING") return { ok: false, message: "Request is no longer pending." };

    const qty = Math.max(1, Number(req.requested_quantity || 1));
    const sub = getSubscriptionById_(req.subscription_id);
    const valid = subscriptionIsRedeemable_(sub, ymdNowIst_());
    if (!valid.ok) return { ok: false, message: valid.message };
    if (Number(sub.remaining_shakes) < qty) return { ok: false, message: "Insufficient shake balance." };

    const priorBalance = Number(sub.remaining_shakes);
    const newBalance = priorBalance - qty;
    const newConsumed = Number(sub.consumed_shakes) + qty;
    const nsSheet = getOrCreateSheet_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"]);
    const nsTable = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "consumed_shakes") + 1).setValue(newConsumed);
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "remaining_shakes") + 1).setValue(newBalance);
    const newStatus = newBalance <= 0 ? "Exhausted" : (newBalance <= 2 ? "Low Balance" : "Active");
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "subscription_status") + 1).setValue(newStatus);

    const txSheet = getOrCreateSheet_(SHAKE_TRANSACTIONS_SHEET_NAME, ["transaction_id", "request_id", "member_id", "subscription_id", "transaction_type", "quantity", "previous_balance", "updated_balance", "transaction_date", "transaction_time", "approved_by", "reversal_reference", "reversal_reason"]);
    const txId = nextSequentialId_(txSheet, 1, "LU-TXN-", 7);
    const now = new Date();
    txSheet.appendRow([txId, requestId, sub.member_id, sub.subscription_id, "REDEEM", qty, priorBalance, newBalance, Utilities.formatDate(now, "Asia/Kolkata", "yyyy-MM-dd"), Utilities.formatDate(now, "Asia/Kolkata", "HH:mm:ss"), approvedBy || "admin", "", ""]);

    reqSheet.getRange(i + 2, colIndex_(t.headers, "request_status") + 1).setValue("APPROVED");
    reqSheet.getRange(i + 2, colIndex_(t.headers, "approved_by") + 1).setValue(approvedBy || "admin");
    reqSheet.getRange(i + 2, colIndex_(t.headers, "approved_at") + 1).setValue(istNow_());
    reqSheet.getRange(i + 2, colIndex_(t.headers, "transaction_id") + 1).setValue(txId);

    appendAuditLog_(approvedBy || "admin", "staff", "APPROVE_SHAKE", "Shake_Request", requestId, priorBalance, newBalance, "Approved shake redemption");
    return { ok: true, message: "Shake approved and deducted.", transactionId: txId, previousBalance: priorBalance, updatedBalance: newBalance, subscriptionStatus: newStatus };
  } finally {
    lock.releaseLock();
  }
}

function rejectShakeRequest_(requestId, reason, rejectedBy) {
  const reqSheet = getOrCreateSheet_(SHAKE_REQUESTS_SHEET_NAME, ["request_id", "member_id", "subscription_id", "requested_quantity", "requested_at", "request_status", "request_source", "approved_by", "approved_at", "rejection_reason", "rejected_at", "transaction_id", "idempotency_key"]);
  const t = getTable_(SHAKE_REQUESTS_SHEET_NAME);
  const i = findRowByField_(t, "request_id", requestId);
  if (i === -1) return { ok: false, message: "Request not found." };
  if (String(t.rows[i][colIndex_(t.headers, "request_status")]) !== "PENDING") return { ok: false, message: "Request is not pending." };
  if (!String(reason || "").trim()) return { ok: false, message: "Rejection reason is required." };
  reqSheet.getRange(i + 2, colIndex_(t.headers, "request_status") + 1).setValue("REJECTED");
  reqSheet.getRange(i + 2, colIndex_(t.headers, "rejection_reason") + 1).setValue(String(reason));
  reqSheet.getRange(i + 2, colIndex_(t.headers, "rejected_at") + 1).setValue(istNow_());
  reqSheet.getRange(i + 2, colIndex_(t.headers, "approved_by") + 1).setValue(rejectedBy || "admin");
  return { ok: true, message: "Request rejected." };
}

function listShakeRequests_(status) {
  const t = getTable_(SHAKE_REQUESTS_SHEET_NAME);
  const wanted = String(status || "PENDING").toUpperCase();
  const out = [];
  for (var i = 0; i < t.rows.length; i++) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (!status || String(obj.request_status).toUpperCase() === wanted) {
      const sub = getSubscriptionById_(obj.subscription_id);
      const member = findMemberById_(obj.member_id);
      obj.member_name = member ? member.full_name : "";
      obj.card_number = sub ? sub.card_number : "";
      obj.package_id = sub ? sub.package_id : "";
      obj.remaining_shakes = sub ? sub.remaining_shakes : "";
      obj.expiry_date = sub ? sub.expiry_date : "";
      out.push(obj);
    }
  }
  return { ok: true, requests: out };
}

function redeemShakeDirect_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const qty = Math.max(1, Number(payload.quantity || 1));
    const sub = getSubscriptionById_(payload.subscriptionId || payload.subscription_id);
    if (!sub) return { ok: false, message: "Subscription not found." };
    if (payload.memberId && String(payload.memberId) !== String(sub.member_id)) return { ok: false, message: "Subscription does not belong to member." };

    // Prevent more than one shake served on the same day without explicit confirmation.
    if (qty > 1 && !payload.confirmMultiple) return { ok: false, message: "Multiple shakes on the same day require explicit staff confirmation." };

    const created = createShakeRequest_({ subscriptionId: sub.subscription_id, memberId: sub.member_id, quantity: qty, source: "STAFF", idempotencyKey: "" });
    if (!created.ok) return created;
    const approved = approveShakeRequest_(created.requestId, payload.servedBy || payload.staffId || "admin");
    if (!approved.ok) return approved;
    saveIdempotentResult_(idemKey, approved);
    return approved;
  } finally {
    lock.releaseLock();
  }
}

function reverseShakeTransaction_(transactionId, reason, adminId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!String(reason || "").trim()) return { ok: false, message: "Reversal reason is required." };
    const txSheet = getOrCreateSheet_(SHAKE_TRANSACTIONS_SHEET_NAME, ["transaction_id", "request_id", "member_id", "subscription_id", "transaction_type", "quantity", "previous_balance", "updated_balance", "transaction_date", "transaction_time", "approved_by", "reversal_reference", "reversal_reason"]);
    const t = getTable_(SHAKE_TRANSACTIONS_SHEET_NAME);
    const i = findRowByField_(t, "transaction_id", transactionId);
    if (i === -1) return { ok: false, message: "Transaction not found." };
    const tx = rowToObj_(t.headers, t.rows[i]);
    if (String(tx.transaction_type) !== "REDEEM") return { ok: false, message: "Only redemption transactions can be reversed." };
    if (String(tx.reversal_reference || "")) return { ok: false, message: "Transaction already reversed." };

    const qty = Number(tx.quantity || 1);
    const sub = getSubscriptionById_(tx.subscription_id);
    if (!sub) return { ok: false, message: "Subscription not found." };

    const priorBalance = Number(sub.remaining_shakes);
    const newBalance = priorBalance + qty;
    const newConsumed = Math.max(0, Number(sub.consumed_shakes) - qty);
    const nsSheet = getOrCreateSheet_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"]);
    const nsTable = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "consumed_shakes") + 1).setValue(newConsumed);
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "remaining_shakes") + 1).setValue(newBalance);
    nsSheet.getRange(sub._rowIndex + 2, colIndex_(nsTable.headers, "subscription_status") + 1).setValue(newBalance <= 0 ? "Exhausted" : (newBalance <= 2 ? "Low Balance" : "Active"));

    const reversalTxId = nextSequentialId_(txSheet, 1, "LU-TXN-", 7);
    const now = new Date();
    txSheet.appendRow([reversalTxId, tx.request_id, tx.member_id, tx.subscription_id, "REVERSAL", qty, priorBalance, newBalance, Utilities.formatDate(now, "Asia/Kolkata", "yyyy-MM-dd"), Utilities.formatDate(now, "Asia/Kolkata", "HH:mm:ss"), adminId || "admin", transactionId, String(reason)]);
    txSheet.getRange(i + 2, colIndex_(t.headers, "reversal_reference") + 1).setValue(reversalTxId);
    txSheet.getRange(i + 2, colIndex_(t.headers, "reversal_reason") + 1).setValue(String(reason));

    appendAuditLog_(adminId || "admin", "admin", "REVERSE_SHAKE", "Shake_Transaction", transactionId, priorBalance, newBalance, String(reason));
    return { ok: true, message: "Transaction reversed.", reversalTransactionId: reversalTxId, updatedBalance: newBalance };
  } finally {
    lock.releaseLock();
  }
}

function getSubscriptionCard_(subscriptionId) {
  const sub = getSubscriptionById_(subscriptionId);
  if (!sub) return { ok: false, message: "Subscription not found." };
  const member = findMemberById_(sub.member_id);
  const txSheet = getOrCreateSheet_(SHAKE_TRANSACTIONS_SHEET_NAME, ["transaction_id", "request_id", "member_id", "subscription_id", "transaction_type", "quantity", "previous_balance", "updated_balance", "transaction_date", "transaction_time", "approved_by", "reversal_reference", "reversal_reason"]);
  const t = getTable_(SHAKE_TRANSACTIONS_SHEET_NAME);
  const history = [];
  for (var i = 0; i < t.rows.length; i++) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (String(obj.subscription_id) === String(subscriptionId)) history.push(obj);
  }
  return {
    ok: true,
    card: {
      cardNumber: sub.card_number,
      memberName: member ? member.full_name : "",
      memberId: sub.member_id,
      packageId: sub.package_id,
      purchaseDate: sub.created_at,
      startDate: sub.start_date,
      expiryDate: sub.expiry_date,
      totalShakes: Number(sub.total_shakes),
      consumedShakes: Number(sub.consumed_shakes),
      remainingShakes: Number(sub.remaining_shakes),
      status: sub.subscription_status,
      paymentStatus: sub.payment_status,
    },
    history: history,
  };
}

// ==================== PAYMENTS + ACTIVATION ====================
function recordPayment_(payload) {
  ensureDatabaseMigrated2027_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const idemKey = String(payload.idempotencyKey || payload.idempotency_key || "");
    const existing = findIdempotentResult_(idemKey);
    if (existing) return Object.assign({ ok: true, duplicate: true }, existing);

    const amountPaid = Number(payload.amountPaid || payload.amount || 0);
    if (amountPaid <= 0) return { ok: false, message: "Payment amount must be greater than zero." };

    const paySheet = getOrCreateSheet_(PAYMENTS_SHEET_NAME, ["payment_id", "member_id", "invoice_id", "purchase_type", "purchase_reference", "amount_due", "amount_paid", "payment_method", "payment_reference", "payment_date", "payment_status", "recorded_by", "created_at"]);
    const paymentId = nextSequentialId_(paySheet, 1, "LU-PAY-", 7);
    const today = ymdNowIst_();
    const method = String(payload.paymentMethod || payload.payment_method || "Cash");

    const invT = getTable_(INVOICES_SHEET_NAME);
    const invIdx = payload.invoiceId ? findRowByField_(invT, "invoice_id", payload.invoiceId) : -1;
    const invoice = invIdx === -1 ? null : rowToObj_(invT.headers, invT.rows[invIdx]);
    const amountDue = invoice ? Number(invoice.total_amount) : amountPaid;
    const paidSoFar = invoice ? Number(invoice.paid_amount) : 0;
    const newPaid = paidSoFar + amountPaid;
    const outstanding = Math.max(0, amountDue - newPaid);
    const payStatus = outstanding <= 0 ? "Paid" : (newPaid > 0 ? "Partially Paid" : "Pending");

    paySheet.appendRow([paymentId, payload.memberId || (invoice ? invoice.member_id : ""), payload.invoiceId || "", payload.purchaseType || "", payload.purchaseReference || "", amountDue, amountPaid, method, payload.paymentReference || "", today, payStatus, payload.recordedBy || "admin", istNow_()]);

    if (invoice && invIdx !== -1) {
      const invSheet = getOrCreateSheet_(INVOICES_SHEET_NAME, ["invoice_id", "invoice_number", "member_id", "invoice_date", "due_date", "subtotal", "discount", "late_fee", "tax", "total_amount", "paid_amount", "outstanding_amount", "invoice_status", "receipt_url"]);
      invSheet.getRange(invIdx + 2, colIndex_(invT.headers, "paid_amount") + 1).setValue(newPaid);
      invSheet.getRange(invIdx + 2, colIndex_(invT.headers, "outstanding_amount") + 1).setValue(outstanding);
      invSheet.getRange(invIdx + 2, colIndex_(invT.headers, "invoice_status") + 1).setValue(payStatus);
    }

    // Activate the purchased component when fully paid.
    if (payStatus === "Paid") {
      const pType = String(payload.purchaseType || "").toLowerCase();
      const pRef = String(payload.purchaseReference || "");
      if (pType === "workout" && pRef) activateWorkoutMembership_(pRef);
      if (pType === "nutrition" && pRef) activateNutritionSubscription_(pRef);
      if (pType === "combo") {
        const comboId = pRef;
        activateCombo_(comboId);
      }
    }

    appendAuditLog_(payload.recordedBy || "admin", "staff", "RECORD_PAYMENT", "Payment", paymentId, paidSoFar, newPaid, method);
    const result = { paymentId: paymentId, invoiceId: payload.invoiceId || "", amountPaid: amountPaid, paymentStatus: payStatus, outstanding: outstanding };
    saveIdempotentResult_(idemKey, result);
    return Object.assign({ ok: true, message: "Payment recorded." }, result);
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function activateWorkoutMembership_(membershipId) {
  const sheet = getOrCreateSheet_(WORKOUT_MEMBERSHIPS_SHEET_NAME, ["membership_id", "member_id", "package_id", "combo_id", "start_date", "expiry_date", "original_fee", "discount", "final_fee", "payment_status", "membership_status", "pricing_snapshot", "created_at"]);
  const t = getTable_(WORKOUT_MEMBERSHIPS_SHEET_NAME);
  const i = findRowByField_(t, "membership_id", membershipId);
  if (i === -1) return false;
  sheet.getRange(i + 2, colIndex_(t.headers, "payment_status") + 1).setValue("Paid");
  const start = String(t.rows[i][colIndex_(t.headers, "start_date")]);
  const today = ymdNowIst_();
  sheet.getRange(i + 2, colIndex_(t.headers, "membership_status") + 1).setValue(start > today ? "Scheduled" : "Active");
  return true;
}

function activateNutritionSubscription_(subscriptionId) {
  const sheet = getOrCreateSheet_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "package_id", "combo_id", "card_number", "subscription_mode", "start_date", "expiry_date", "total_shakes", "consumed_shakes", "remaining_shakes", "amount", "payment_status", "subscription_status", "created_at"]);
  const t = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
  const i = findRowByField_(t, "subscription_id", subscriptionId);
  if (i === -1) return false;
  sheet.getRange(i + 2, colIndex_(t.headers, "payment_status") + 1).setValue("Paid");
  const start = String(t.rows[i][colIndex_(t.headers, "start_date")]);
  const today = ymdNowIst_();
  sheet.getRange(i + 2, colIndex_(t.headers, "subscription_status") + 1).setValue(start > today ? "Scheduled" : "Active");
  return true;
}

function activateCombo_(comboId) {
  const t = getTable_(COMBO_SUBSCRIPTIONS_SHEET_NAME);
  const i = findRowByField_(t, "combo_id", comboId);
  if (i === -1) return false;
  const combo = rowToObj_(t.headers, t.rows[i]);
  activateWorkoutMembership_(combo.workout_membership_id);
  activateNutritionSubscription_(combo.nutrition_subscription_id);
  return true;
}

// ==================== MEMBER OTP + DASHBOARD ====================
function requestMemberOtp_(email) {
  ensureDatabaseMigrated2027_();
  const norm = normalizeEmail_(email);
  const member = findMemberByEmail_(norm);
  // Do not reveal whether the email exists.
  const generic = { ok: true, message: "If the email is registered for the member portal, an OTP has been sent." };
  if (!member) return generic;
  if (String(member.digital_portal_enabled) !== "true") return generic;

  const otp = generateOtp_();
  const salt = generateSalt_();
  const hash = createSecureHash_(otp, salt);
  const now = new Date();
  const expires = new Date(now.getTime() + 5 * 60 * 1000);
  const sheet = getOrCreateSheet_(AUTH_OTP_SHEET_NAME, ["otp_request_id", "member_id", "email", "otp_hash", "created_at", "expires_at", "failed_attempts", "used_at", "status"]);
  // Invalidate previous OTPs for this email.
  const t = getTable_(AUTH_OTP_SHEET_NAME);
  const emailCol = colIndex_(t.headers, "email");
  const statusCol = colIndex_(t.headers, "status");
  for (var i = 0; i < t.rows.length; i++) {
    if (normalizeEmail_(t.rows[i][emailCol]) === norm && String(t.rows[i][statusCol]) === "ACTIVE") {
      sheet.getRange(i + 2, statusCol + 1).setValue("INVALIDATED");
    }
  }
  const otpId = nextSequentialId_(sheet, 1, "LU-OTP-", 7);
  sheet.appendRow([otpId, member.member_id, norm, hash + ":" + salt, now, expires, 0, "", "ACTIVE"]);
  MailApp.sendEmail({ to: norm, subject: "Your Level Up Member OTP", body: "Your one-time password is: " + otp + "\nIt expires in 5 minutes." });
  return generic;
}

function verifyMemberOtp_(email, otp) {
  const norm = normalizeEmail_(email);
  const code = String(otp || "").trim();
  const sheet = getOrCreateSheet_(AUTH_OTP_SHEET_NAME, ["otp_request_id", "member_id", "email", "otp_hash", "created_at", "expires_at", "failed_attempts", "used_at", "status"]);
  const t = getTable_(AUTH_OTP_SHEET_NAME);
  const emailCol = colIndex_(t.headers, "email");
  const statusCol = colIndex_(t.headers, "status");
  for (var i = t.rows.length - 1; i >= 0; i--) {
    if (normalizeEmail_(t.rows[i][emailCol]) !== norm) continue;
    if (String(t.rows[i][statusCol]) !== "ACTIVE") continue;
    const row = rowToObj_(t.headers, t.rows[i]);
    const fails = Number(row.failed_attempts || 0);
    if (fails >= 5) { sheet.getRange(i + 2, statusCol + 1).setValue("LOCKED"); return { ok: false, message: "Too many attempts." }; }
    if (new Date(row.expires_at) < new Date()) { sheet.getRange(i + 2, statusCol + 1).setValue("EXPIRED"); return { ok: false, message: "OTP expired." }; }
    const parts = String(row.otp_hash).split(":");
    const hash = createSecureHash_(code, parts[1]);
    if (hash !== parts[0]) {
      sheet.getRange(i + 2, colIndex_(t.headers, "failed_attempts") + 1).setValue(fails + 1);
      return { ok: false, message: "Invalid OTP." };
    }
    sheet.getRange(i + 2, statusCol + 1).setValue("USED");
    sheet.getRange(i + 2, colIndex_(t.headers, "used_at") + 1).setValue(istNow_());
    const sessionToken = Utilities.getUuid() + "-" + Utilities.getUuid();
    const sessionsSheet = getOrCreateSheet_(USER_SESSIONS_SHEET_NAME, ["session_id", "member_id", "session_token_hash", "created_at", "expires_at", "last_activity", "revoked_at", "status"]);
    const sid = nextSequentialId_(sessionsSheet, 1, "LU-SES-", 7);
    const exp = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    sessionsSheet.appendRow([sid, row.member_id, createSecureHash_(sessionToken, "sess"), istNow_(), exp, istNow_(), "", "ACTIVE"]);
    return { ok: true, message: "Login successful.", sessionToken: sessionToken, memberId: row.member_id };
  }
  return { ok: false, message: "Invalid or expired OTP." };
}

function getMemberDashboardBySession_(sessionToken) {
  const tokenHash = createSecureHash_(String(sessionToken || ""), "sess");
  const t = getTable_(USER_SESSIONS_SHEET_NAME);
  const i = findRowByField_(t, "session_token_hash", tokenHash);
  if (i === -1) return { ok: false, message: "Invalid session." };
  const sess = rowToObj_(t.headers, t.rows[i]);
  if (String(sess.status) !== "ACTIVE" || new Date(sess.expires_at) < new Date()) return { ok: false, message: "Session expired." };
  return getMemberDashboard_(sess.member_id);
}

function getMemberDashboard_(memberId) {
  const member = findMemberById_(memberId);
  if (!member) return { ok: false, message: "Member not found." };
  const workouts = getTable_(WORKOUT_MEMBERSHIPS_SHEET_NAME);
  const nutritions = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
  const combos = getTable_(COMBO_SUBSCRIPTIONS_SHEET_NAME);
  const payments = getTable_(PAYMENTS_SHEET_NAME);
  const memberWorkouts = workouts.rows.map(function (r) { return rowToObj_(workouts.headers, r); }).filter(function (o) { return String(o.member_id) === String(memberId); });
  const memberNutritions = nutritions.rows.map(function (r) { return rowToObj_(nutritions.headers, r); }).filter(function (o) { return String(o.member_id) === String(memberId); });
  const memberCombos = combos.rows.map(function (r) { return rowToObj_(combos.headers, r); }).filter(function (o) { return String(o.member_id) === String(memberId); });
  const memberPayments = payments.rows.map(function (r) { return rowToObj_(payments.headers, r); }).filter(function (o) { return String(o.member_id) === String(memberId); });
  return {
    ok: true,
    member: member,
    workoutMemberships: memberWorkouts,
    nutritionSubscriptions: memberNutritions,
    combos: memberCombos,
    payments: memberPayments,
  };
}

// ==================== RULES / POLICY VERSIONS ====================
var POLICY_VERSIONS_SHEET_NAME = "Policy_Versions";
var STAFF_SHEET_NAME = "Staff";

function ensureSupportSheets_() {
  getOrCreateSheet_(POLICY_VERSIONS_SHEET_NAME, ["version_id", "policy_type", "version", "content_json", "published_at", "published_by", "active"]);
  getOrCreateSheet_(STAFF_SHEET_NAME, ["staff_id", "email", "name", "role", "active"]);
  const staffSheet = getOrCreateSheet_(STAFF_SHEET_NAME, ["staff_id", "email", "name", "role", "active"]);
  if (staffSheet.getLastRow() < 2) {
    staffSheet.appendRow(["STF-00001", "sayaliwani97@gmail.com", "Sayali Wani", "SuperAdministrator", "true"]);
  }
  ensureCrmSheets_();
  ensureMembershipSheets_();
}

function getStaffByEmail_(email) {
  const norm = normalizeEmail_(email);
  const t = getTable_(STAFF_SHEET_NAME);
  for (var i = 0; i < t.rows.length; i++) {
    if (normalizeEmail_(t.rows[i][colIndex_(t.headers, "email")]) === norm) return rowToObj_(t.headers, t.rows[i]);
  }
  return null;
}

function publishPolicy_(policyType, content, publishedBy) {
  ensureSupportSheets_();
  if (!policyType) return { ok: false, message: "Policy type is required." };
  const sheet = getOrCreateSheet_(POLICY_VERSIONS_SHEET_NAME, ["version_id", "policy_type", "version", "content_json", "published_at", "published_by", "active"]);
  const t = getTable_(POLICY_VERSIONS_SHEET_NAME);
  let maxVersion = 0;
  for (var i = 0; i < t.rows.length; i++) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (String(obj.policy_type) === String(policyType)) {
      maxVersion = Math.max(maxVersion, Number(obj.version || 0));
      if (String(obj.active) === "true") sheet.getRange(i + 2, colIndex_(t.headers, "active") + 1).setValue("false");
    }
  }
  const version = maxVersion + 1;
  const versionId = nextSequentialId_(sheet, 1, "POL-", 6);
  sheet.appendRow([versionId, String(policyType), version, typeof content === "string" ? content : JSON.stringify(content), istNow_(), publishedBy || "admin", "true"]);
  appendAuditLog_(publishedBy || "admin", "admin", "PUBLISH_POLICY", "Policy", policyType, maxVersion, version, "");
  return { ok: true, version: version, versionId: versionId };
}

function getPublishedPolicy_(policyType) {
  ensureSupportSheets_();
  const t = getTable_(POLICY_VERSIONS_SHEET_NAME);
  for (var i = t.rows.length - 1; i >= 0; i--) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (String(obj.policy_type) === String(policyType) && String(obj.active) === "true") return { ok: true, policy: obj };
  }
  return { ok: false, message: "No published policy found." };
}

function policyVersionHistory_(policyType) {
  const t = getTable_(POLICY_VERSIONS_SHEET_NAME);
  const out = [];
  for (var i = 0; i < t.rows.length; i++) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (!policyType || String(obj.policy_type) === String(policyType)) out.push(obj);
  }
  return { ok: true, history: out };
}

function acceptPolicy_(payload) {
  if (!payload.memberId || !payload.policyType) return { ok: false, message: "Member and policy type are required." };
  let version = payload.policyVersion;
  if (!version) {
    const pub = getPublishedPolicy_(payload.policyType);
    version = pub.ok ? pub.policy.version : 1;
  }
  const sheet = getOrCreateSheet_(POLICY_ACCEPTANCE_SHEET_NAME, ["acceptance_id", "member_id", "policy_type", "policy_version", "accepted_at"]);
  const id = nextSequentialId_(sheet, 1, "ACC-", 7);
  sheet.appendRow([id, payload.memberId, payload.policyType, version, istNow_()]);
  return { ok: true, acceptanceId: id, policyVersion: version };
}

// ==================== PACKAGE MANAGEMENT ====================
function validatePackageForSave_(p) {
  if (!p.package_id) return "package_id is required.";
  if (!String(p.package_name || "").trim()) return "package_name is required.";
  const reg = Number(p.regular_price || 0);
  const fin = Number(p.final_price || 0);
  if (fin < 0 || reg < 0) return "Prices cannot be negative.";
  if (fin > reg) return "final_price cannot exceed regular_price.";
  if (p.package_type === "combo") {
    const wa = Number(p.workout_amount || 0);
    const na = Number(p.nutrition_amount || 0);
    if (Math.abs((wa + na) - fin) > 0.01) return "Combo validation failed: workout_amount + nutrition_amount must equal final_price.";
    if (String(p.package_type) === "combo" && /personal|online/i.test(String(p.package_id))) return "Personal/online packages cannot be combos.";
  }
  return "";
}

function savePackage_(pkg, actorEmail) {
  ensureDatabaseMigrated2027_();
  const err = validatePackageForSave_(pkg);
  if (err) return { ok: false, message: err };
  const sheet = getOrCreateSheet_(PACKAGES_SHEET_NAME, ["package_id", "package_name", "package_type", "duration_value", "duration_unit", "total_shakes", "shake_validity", "regular_price", "final_price", "workout_amount", "nutrition_amount", "discount", "effective_from", "active", "display_order", "featured"]);
  const t = getTable_(PACKAGES_SHEET_NAME);
  const row = [
    pkg.package_id, pkg.package_name, pkg.package_type, Number(pkg.duration_value || 0), pkg.duration_unit || "day",
    Number(pkg.total_shakes || 0), Number(pkg.shake_validity || 0), Number(pkg.regular_price || 0), Number(pkg.final_price || 0),
    Number(pkg.workout_amount || 0), Number(pkg.nutrition_amount || 0), Number(pkg.discount || 0),
    pkg.effective_from || ymdNowIst_(), pkg.active === false ? "false" : (String(pkg.active) === "false" ? "false" : "true"),
    Number(pkg.display_order || 0), pkg.featured === true || String(pkg.featured) === "true" ? "true" : "false",
  ];
  const i = findRowByField_(t, "package_id", pkg.package_id);
  if (i === -1) {
    sheet.appendRow(row);
  } else {
    sheet.getRange(i + 2, 1, 1, row.length).setValues([row]);
  }
  appendAuditLog_(actorEmail || "admin", "admin", "SAVE_PACKAGE", "Package", pkg.package_id, i === -1 ? "" : "existing", "updated", "");
  return { ok: true, message: "Package saved. Existing purchases keep their pricing snapshot." };
}

function listPackagesAdmin_() {
  ensureDatabaseMigrated2027_();
  return { ok: true, packages: getAllPackages_() };
}

// ==================== LATE FEES ====================
function getSettingNumber_(key, fallback) {
  const t = getTable_(SETTINGS_SHEET_NAME);
  const i = findRowByField_(t, "setting_key", key);
  if (i === -1) return fallback;
  const val = Number(t.rows[i][colIndex_(t.headers, "setting_value")]);
  return isNaN(val) ? fallback : val;
}

function computeLateFee_(dueDateYmd, asOfYmd) {
  const due = parseYmd_(dueDateYmd);
  const asOf = parseYmd_(asOfYmd || ymdNowIst_());
  const days = Math.floor((asOf.getTime() - due.getTime()) / (24 * 60 * 60 * 1000));
  const grace = getSettingNumber_("late_fee_grace_days", 5);
  const fee6to10 = getSettingNumber_("late_fee_day6_to_10", 200);
  const fee11plus = getSettingNumber_("late_fee_day11_plus", 500);
  let fee = 0;
  if (days > grace + 5) fee = fee11plus;       // day 11 onwards (grace=5 => >=11)
  else if (days > grace) fee = fee6to10;       // days 6-10
  return { ok: true, daysOverdue: Math.max(days, 0), lateFee: fee };
}

// ==================== NOTIFICATIONS ====================
function queueNotification_(payload) {
  const testMode = (function () {
    const t = getTable_(SETTINGS_SHEET_NAME);
    const i = findRowByField_(t, "setting_key", "notification_test_mode");
    if (i === -1) return true;
    return String(t.rows[i][colIndex_(t.headers, "setting_value")]).toLowerCase() !== "false";
  })();

  const idemKey = String(payload.idempotencyKey || "");
  if (idemKey) {
    const existing = findIdempotentResult_("notif:" + idemKey);
    if (existing) return { ok: true, duplicate: true };
  }

  const sheet = getOrCreateSheet_(EMAIL_QUEUE_SHEET_NAME, ["queue_id", "member_id", "recipient_email", "template_id", "related_entity_id", "payload", "scheduled_at", "status", "retry_count", "idempotency_key"]);
  const queueId = nextSequentialId_(sheet, 1, "QUE-", 7);
  const recipient = normalizeEmail_(payload.recipientEmail);
  let status = "QUEUED";
  if (testMode) status = "TEST_SUPPRESSED";
  else if (recipient) {
    try {
      MailApp.sendEmail({ to: recipient, subject: String(payload.subject || "Wani's Club Level Up"), body: String(payload.body || "") });
      status = "SENT";
      const logSheet = getOrCreateSheet_(EMAIL_LOGS_SHEET_NAME, ["email_id", "queue_id", "recipient_email", "template_name", "sent_at", "delivery_status", "error_message", "related_entity_id"]);
      logSheet.appendRow([nextSequentialId_(logSheet, 1, "EML-", 7), queueId, recipient, payload.templateName || "", istNow_(), "SENT", "", payload.relatedEntityId || ""]);
    } catch (e) { status = "FAILED"; }
  }
  sheet.appendRow([queueId, payload.memberId || "", recipient, payload.templateName || "", payload.relatedEntityId || "", JSON.stringify(payload.payload || {}), istNow_(), status, 0, idemKey]);
  if (idemKey) saveIdempotentResult_("notif:" + idemKey, { queueId: queueId });
  return { ok: true, queueId: queueId, status: status };
}

function listEmailQueue_() {
  const t = getTable_(EMAIL_QUEUE_SHEET_NAME);
  return { ok: true, queue: t.rows.map(function (r) { return rowToObj_(t.headers, r); }) };
}

// ==================== MEMBERS / REPORTS / DASHBOARD ====================
function listMembers_() {
  const t = getTable_(MEMBERS_SHEET_NAME);
  return { ok: true, members: t.rows.map(function (r) { return rowToObj_(t.headers, r); }) };
}

function getAuditLogs_() {
  const t = getTable_(AUDIT_LOGS_SHEET_NAME);
  return { ok: true, logs: t.rows.map(function (r) { return rowToObj_(t.headers, r); }) };
}

function getDashboardSummary_(asOfYmd) {
  const today = asOfYmd || ymdNowIst_();
  const members = getTable_(MEMBERS_SHEET_NAME);
  const wm = getTable_(WORKOUT_MEMBERSHIPS_SHEET_NAME);
  const ns = getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME);
  const tx = getTable_(SHAKE_TRANSACTIONS_SHEET_NAME);

  const objs = function (t) { return t.rows.map(function (r) { return rowToObj_(t.headers, r); }); };
  const wmList = objs(wm);
  const nsList = objs(ns);
  const txList = objs(tx);

  const activeWm = wmList.filter(function (m) { return ["Active", "Expiring Soon"].indexOf(String(m.membership_status)) !== -1; });
  const activeNs = nsList.filter(function (s) { return String(s.subscription_status) === "Active" || String(s.subscription_status) === "Low Balance"; });

  let totalShakesSold = 0, totalConsumed = 0, totalRemaining = 0;
  nsList.forEach(function (s) {
    totalShakesSold += Number(s.total_shakes || 0);
    totalConsumed += Number(s.consumed_shakes || 0);
    totalRemaining += Number(s.remaining_shakes || 0);
  });

  let servedToday = 0;
  txList.forEach(function (x) {
    if (String(x.transaction_type) === "REDEEM" && String(x.transaction_date) === today) servedToday += Number(x.quantity || 0);
  });

  let workoutRevenue = 0, nutritionRevenue = 0;
  wmList.forEach(function (m) { if (String(m.payment_status) === "Paid") workoutRevenue += Number(m.final_fee || 0); });
  nsList.forEach(function (s) { if (String(s.payment_status) === "Paid") nutritionRevenue += Number(s.amount || 0); });

  const expiringWorkout = activeWm.filter(function (m) { return String(m.expiry_date) >= today && String(m.expiry_date) <= formatYmd_(addDays_(parseYmd_(today), 7)); }).length;
  const expiringNutrition = activeNs.filter(function (s) { return String(s.expiry_date) >= today && String(s.expiry_date) <= formatYmd_(addDays_(parseYmd_(today), 7)); }).length;

  const uniqueMemberIds = {};
  activeWm.forEach(function (m) { uniqueMemberIds[String(m.member_id)] = true; });
  activeNs.forEach(function (s) { uniqueMemberIds[String(s.member_id)] = true; });

  return {
    ok: true,
    asOf: today,
    totalActiveMembers: Object.keys(uniqueMemberIds).length,
    activeWorkoutMemberships: activeWm.length,
    activeShakeSubscriptions: activeNs.length,
    totalShakesSold: totalShakesSold,
    totalShakesConsumed: totalConsumed,
    totalRemainingShakes: totalRemaining,
    shakesServedToday: servedToday,
    expiringWorkoutMemberships: expiringWorkout,
    expiringShakeSubscriptions: expiringNutrition,
    workoutRevenue: workoutRevenue,
    nutritionRevenue: nutritionRevenue,
    totalRevenue: workoutRevenue + nutritionRevenue,
  };
}

function getReports_(type) {
  const t = type === "nutrition" ? getTable_(NUTRITION_SUBSCRIPTIONS_SHEET_NAME)
    : type === "workout" ? getTable_(WORKOUT_MEMBERSHIPS_SHEET_NAME)
    : type === "combo" ? getTable_(COMBO_SUBSCRIPTIONS_SHEET_NAME)
    : getTable_(PAYMENTS_SHEET_NAME);
  return { ok: true, type: type || "payments", rows: t.rows.map(function (r) { return rowToObj_(t.headers, r); }) };
}

// ==================== 2027 CMS DEFAULTS MIGRATION ====================
function getDefaultTrialPromo_() {
  return {
    enabled: true,
    includeShake: true,
    badge: "Limited Offer",
    title: "Free 2-Day Trial + Shake",
    titleWithoutShake: "Free 2-Day Trial",
    description: "We are offering a 2-day free trial + 1 complimentary shake. Fill the trial form to register and visit the club without any calls.",
    descriptionWithoutShake: "We are offering a 2-day free trial. Fill the trial form to register and visit the club without any calls.",
    ctaText: "Claim Free Trial + Shake",
    ctaTextWithoutShake: "Claim Free Trial",
  };
}

function ensureCmsKeys2027_() {
  const sheet = getOrCreateSheet_(CMS_SHEET_NAME, ["key", "value"]);
  const lastRow = sheet.getLastRow();
  const rows = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, 2).getValues() : [];
  const map = {};
  rows.forEach(function (row, idx) {
    const key = String(row[0] || "").trim();
    if (key) map[key] = { row: idx + 2, value: String(row[1] || "") };
  });

  const ensureKey = function (key, jsonValue) {
    if (!(key in map)) {
      sheet.appendRow([key, jsonValue]);
      map[key] = { row: sheet.getLastRow(), value: jsonValue };
    }
  };

  ensureKey("trialPromo", JSON.stringify(getDefaultTrialPromo_()));
  ensureKey("whatsappNumber", JSON.stringify("919158243377"));
  ensureKey("lapRegistrationEnabled", JSON.stringify(true));

  // Ensure default admin notification email is present without touching SMTP credentials.
  if (!("emailSettings" in map)) {
    ensureKey("emailSettings", JSON.stringify({
      enabled: false,
      provider: "gmail",
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      user: "",
      password: "",
      fromName: "Wani's Club Level Up",
      fromEmail: "",
      adminNotifyEmails: ["sayaliwani97@gmail.com"],
    }));
  } else {
    try {
      const es = JSON.parse(map.emailSettings.value || "{}");
      const emails = Array.isArray(es.adminNotifyEmails) ? es.adminNotifyEmails.map(function (e) { return String(e || "").trim(); }).filter(Boolean) : [];
      const hasDefault = emails.some(function (e) { return String(e).toLowerCase() === "sayaliwani97@gmail.com"; });
      if (!hasDefault) {
        emails.push("sayaliwani97@gmail.com");
        es.adminNotifyEmails = emails;
        sheet.getRange(map.emailSettings.row, 2).setValue(JSON.stringify(es));
      }
    } catch (err) {
      // leave existing emailSettings untouched if it cannot be parsed
    }
  }
}

// ==================== CRM (LEADS PIPELINE) ====================
var CRM_LEADS_SHEET_NAME = "CRM_Leads";
var CRM_NOTES_SHEET_NAME = "CRM_Notes";

function ensureCrmSheets_() {
  getOrCreateSheet_(CRM_LEADS_SHEET_NAME, ["lead_id", "full_name", "mobile", "email", "goal", "message", "source", "stage", "assigned_to", "created_at", "updated_at"]);
  getOrCreateSheet_(CRM_NOTES_SHEET_NAME, ["note_id", "lead_id", "note_type", "content", "follow_up_date", "created_by", "created_at"]);
  getOrCreateSheet_("Email_Unsubscribes", ["email", "source", "unsubscribed_at"]);
}

function unsubscribeEmail_(email, source) {
  const norm = normalizeEmail_(email);
  if (!norm) return { ok: false, message: "Email is required." };
  const sheet = getOrCreateSheet_("Email_Unsubscribes", ["email", "source", "unsubscribed_at"]);
  const t = getTable_("Email_Unsubscribes");
  const i = findRowByField_(t, "email", norm);
  if (i === -1) {
    sheet.appendRow([norm, String(source || "link"), istNow_()]);
  } else {
    sheet.getRange(i + 2, colIndex_(t.headers, "source") + 1).setValue(String(source || "link"));
    sheet.getRange(i + 2, colIndex_(t.headers, "unsubscribed_at") + 1).setValue(istNow_());
  }
  return { ok: true, message: "Unsubscribed." };
}

function createLead_(payload) {
  ensureCrmSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const name = String(payload.fullName || payload.name || "").trim();
    const mobile = normalizeMobile_(payload.mobile || payload.phone);
    const email = normalizeEmail_(payload.email);
    const goal = String(payload.goal || payload.fitnessGoal || "Not specified").trim();
    const message = String(payload.message || payload.notes || "").trim();
    const source = String(payload.source || "Website Enquiry").trim();

    if (!name) return { ok: false, message: "Name is required." };
    if (!mobile && !email) return { ok: false, message: "Mobile number or email is required." };

    const sheet = getOrCreateSheet_(CRM_LEADS_SHEET_NAME, ["lead_id", "full_name", "mobile", "email", "goal", "message", "source", "stage", "assigned_to", "created_at", "updated_at"]);
    const t = getTable_(CRM_LEADS_SHEET_NAME);
    const mobileCol = colIndex_(t.headers, "mobile");
    const emailCol = colIndex_(t.headers, "email");
    for (var i = 0; i < t.rows.length; i++) {
      const rowMobile = normalizeMobile_(t.rows[i][mobileCol]);
      const rowEmail = normalizeEmail_(t.rows[i][emailCol]);
      const matched = (mobile && rowMobile === mobile) || (email && rowEmail === email);
      if (matched) {
        const existingId = String(t.rows[i][colIndex_(t.headers, "lead_id")]);
        sheet.getRange(i + 2, colIndex_(t.headers, "goal") + 1).setValue(goal);
        if (message) sheet.getRange(i + 2, colIndex_(t.headers, "message") + 1).setValue(message);
        sheet.getRange(i + 2, colIndex_(t.headers, "updated_at") + 1).setValue(istNow_());
        return { ok: true, leadId: existingId, duplicate: true, message: "Lead already exists." };
      }
    }

    const leadId = nextSequentialId_(sheet, 1, "LU-LEAD-", 5);
    const now = istNow_();
    sheet.appendRow([leadId, name, mobile, email, goal, message, source, "ENQUIRY", "", now, now]);
    return { ok: true, leadId: leadId, duplicate: false };
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function listLeads_() {
  ensureCrmSheets_();
  const t = getTable_(CRM_LEADS_SHEET_NAME);
  const notes = getTable_(CRM_NOTES_SHEET_NAME);
  const noteCounts = {};
  const followUps = {};
  for (var i = 0; i < notes.rows.length; i++) {
    const lid = String(notes.rows[i][colIndex_(notes.headers, "lead_id")]);
    noteCounts[lid] = (noteCounts[lid] || 0) + 1;
    const fu = String(notes.rows[i][colIndex_(notes.headers, "follow_up_date")] || "");
    if (fu) {
      if (!followUps[lid] || fu > followUps[lid]) followUps[lid] = fu;
    }
  }
  const leads = t.rows.map(function (r) {
    const obj = rowToObj_(t.headers, r);
    obj.note_count = noteCounts[String(obj.lead_id)] || 0;
    obj.next_follow_up = followUps[String(obj.lead_id)] || "";
    return obj;
  });
  return { ok: true, leads: leads };
}

function updateLeadStage_(leadId, stage, assignedTo) {
  ensureCrmSheets_();
  const allowed = ["ENQUIRY", "REGISTERED", "INTERESTED", "CONFUSED", "NOT_INTERESTED"];
  const st = String(stage || "").toUpperCase();
  if (!leadId) return { ok: false, message: "Lead ID is required." };
  if (allowed.indexOf(st) === -1) return { ok: false, message: "Invalid stage." };
  const sheet = getOrCreateSheet_(CRM_LEADS_SHEET_NAME, ["lead_id", "full_name", "mobile", "email", "goal", "message", "source", "stage", "assigned_to", "created_at", "updated_at"]);
  const t = getTable_(CRM_LEADS_SHEET_NAME);
  const i = findRowByField_(t, "lead_id", leadId);
  if (i === -1) return { ok: false, message: "Lead not found." };
  const previous = String(t.rows[i][colIndex_(t.headers, "stage")]);
  sheet.getRange(i + 2, colIndex_(t.headers, "stage") + 1).setValue(st);
  sheet.getRange(i + 2, colIndex_(t.headers, "updated_at") + 1).setValue(istNow_());
  if (assignedTo !== undefined) {
    sheet.getRange(i + 2, colIndex_(t.headers, "assigned_to") + 1).setValue(String(assignedTo || ""));
  }
  appendAuditLog_(String(assignedTo || "admin"), "admin", "UPDATE_LEAD_STAGE", "Lead", leadId, previous, st, "");
  return { ok: true, message: "Stage updated to " + st + "." };
}

function addLeadNote_(payload) {
  ensureCrmSheets_();
  const leadId = String(payload.leadId || "").trim();
  const content = String(payload.content || "").trim();
  if (!leadId || !content) return { ok: false, message: "Lead and note content are required." };
  const notesSheet = getOrCreateSheet_(CRM_NOTES_SHEET_NAME, ["note_id", "lead_id", "note_type", "content", "follow_up_date", "created_by", "created_at"]);
  const noteType = String(payload.noteType || "NOTE").toUpperCase() === "FOLLOWUP" ? "FOLLOWUP" : "NOTE";
  const noteId = nextSequentialId_(notesSheet, 1, "LU-NOTE-", 6);
  notesSheet.appendRow([noteId, leadId, noteType, content, String(payload.followUpDate || ""), String(payload.createdBy || "admin"), istNow_()]);

  const leadsSheet = getOrCreateSheet_(CRM_LEADS_SHEET_NAME, ["lead_id", "full_name", "mobile", "email", "goal", "message", "source", "stage", "assigned_to", "created_at", "updated_at"]);
  const lt = getTable_(CRM_LEADS_SHEET_NAME);
  const li = findRowByField_(lt, "lead_id", leadId);
  if (li !== -1) leadsSheet.getRange(li + 2, colIndex_(lt.headers, "updated_at") + 1).setValue(istNow_());

  return { ok: true, noteId: noteId, message: "Saved." };
}

function listLeadNotes_(leadId) {
  ensureCrmSheets_();
  const t = getTable_(CRM_NOTES_SHEET_NAME);
  const notes = [];
  for (var i = 0; i < t.rows.length; i++) {
    const obj = rowToObj_(t.headers, t.rows[i]);
    if (String(obj.lead_id) === String(leadId)) notes.push(obj);
  }
  notes.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
  return { ok: true, notes: notes };
}

// ==================== ADMISSIONS + MEMBER SUBSCRIPTIONS ====================
var ADMISSIONS_SHEET_NAME = "Admissions";
var MEMBER_SUBSCRIPTIONS_SHEET_NAME = "Member_Subscriptions";

function ensureMembershipSheets_() {
  getOrCreateSheet_(ADMISSIONS_SHEET_NAME, ["admission_id", "member_id", "full_name", "mobile", "email", "dob", "gender", "address", "fitness_goal", "joining_date", "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relation", "health_info", "liability_accepted", "liability_accepted_at", "admission_date", "created_at"]);
  getOrCreateSheet_(MEMBER_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "plan_name", "duration_months", "duration_days", "start_date", "expiry_date", "fee_amount", "amount_paid", "payment_status", "status", "payment_method", "notes", "created_at", "updated_at"]);
}

function computeSubscriptionExpiry_(startYmd, durationMonths, durationDays) {
  const start = parseYmd_(startYmd);
  if (Number(durationDays) > 0) return formatYmd_(addDays_(start, Number(durationDays) - 1));
  const months = Number(durationMonths) || 1;
  return formatYmd_(addDays_(addMonthsClamped_(start, months), -1));
}

function deriveSubscriptionStatus_(expiryYmd) {
  const today = ymdNowIst_();
  if (String(expiryYmd) < today) return "EXPIRED";
  const daysLeft = Math.floor((parseYmd_(expiryYmd).getTime() - parseYmd_(today).getTime()) / 86400000);
  return daysLeft <= 7 ? "EXPIRING_SOON" : "ACTIVE";
}

function daysLeftUntil_(ymd) {
  const today = ymdNowIst_();
  return Math.floor((parseYmd_(ymd).getTime() - parseYmd_(today).getTime()) / 86400000);
}

function refreshSubscriptionStatuses_() {
  const sheet = getOrCreateSheet_(MEMBER_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "plan_name", "duration_months", "duration_days", "start_date", "expiry_date", "fee_amount", "amount_paid", "payment_status", "status", "payment_method", "notes", "created_at", "updated_at"]);
  const t = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
  const expiryCol = colIndex_(t.headers, "expiry_date");
  const statusCol = colIndex_(t.headers, "status");
  if (expiryCol === -1 || statusCol === -1) return;
  for (var i = 0; i < t.rows.length; i++) {
    const current = String(t.rows[i][statusCol] || "").toUpperCase();
    if (current === "CANCELLED") continue;
    const derived = deriveSubscriptionStatus_(t.rows[i][expiryCol]);
    if (current !== derived) sheet.getRange(i + 2, statusCol + 1).setValue(derived);
  }
}

function createMemberSubscriptionCore_(payload) {
  const memberId = String(payload.memberId || "").trim();
  if (!memberId) return { ok: false, message: "Member is required." };

  let planName = String(payload.planName || "").trim();
  let durationMonths = Number(payload.durationMonths || 0);
  let durationDays = Number(payload.durationDays || 0);
  let feeAmount = Number(payload.feeAmount || 0);

  if (payload.packageId) {
    const pkg = getPackageById_(payload.packageId);
    if (pkg) {
      if (!planName) planName = String(pkg.package_name || "");
      if (!feeAmount) feeAmount = Number(pkg.final_price || 0);
      if (!durationMonths && !durationDays) {
        if (String(pkg.duration_unit) === "month") durationMonths = Number(pkg.duration_value) || 1;
        else durationDays = Number(pkg.duration_value) || 30;
      }
    }
  }

  if (!planName) return { ok: false, message: "Plan name is required." };
  if (!durationMonths && !durationDays) return { ok: false, message: "Plan duration is required." };

  const startDate = String(payload.startDate || ymdNowIst_());
  const expiryDate = computeSubscriptionExpiry_(startDate, durationMonths, durationDays);
  const amountPaid = Number(payload.amountPaid != null ? payload.amountPaid : feeAmount);
  const paymentStatus = amountPaid >= feeAmount ? "PAID" : (amountPaid > 0 ? "PARTIAL" : "PENDING");

  const sheet = getOrCreateSheet_(MEMBER_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "plan_name", "duration_months", "duration_days", "start_date", "expiry_date", "fee_amount", "amount_paid", "payment_status", "status", "payment_method", "notes", "created_at", "updated_at"]);
  const id = nextSequentialId_(sheet, 1, "LU-SUB-", 5);
  const status = deriveSubscriptionStatus_(expiryDate);
  sheet.appendRow([id, memberId, planName, durationMonths, durationDays, startDate, expiryDate, feeAmount, amountPaid, paymentStatus, status, String(payload.paymentMethod || "Cash"), String(payload.notes || ""), istNow_(), istNow_()]);
  return { ok: true, subscriptionId: id, memberId: memberId, planName: planName, startDate: startDate, expiryDate: expiryDate, status: status, paymentStatus: paymentStatus };
}

function createMemberSubscription_(payload) {
  ensureDatabaseMigrated2027_();
  ensureMembershipSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return createMemberSubscriptionCore_(payload || {});
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function renewMemberSubscription_(subscriptionId, payload) {
  ensureDatabaseMigrated2027_();
  ensureMembershipSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
    const i = findRowByField_(t, "subscription_id", subscriptionId);
    if (i === -1) return { ok: false, message: "Subscription not found." };
    const old = rowToObj_(t.headers, t.rows[i]);
    const p = payload || {};
    let startDate = String(p.startDate || "");
    if (!startDate) {
      const oldExpiry = String(old.expiry_date || "");
      const today = ymdNowIst_();
      startDate = oldExpiry && oldExpiry >= today ? formatYmd_(addDays_(parseYmd_(oldExpiry), 1)) : today;
    }
    return createMemberSubscriptionCore_({
      memberId: old.member_id,
      planName: p.planName || old.plan_name,
      durationMonths: p.durationMonths != null ? p.durationMonths : old.duration_months,
      durationDays: p.durationDays != null ? p.durationDays : old.duration_days,
      feeAmount: p.feeAmount != null ? p.feeAmount : old.fee_amount,
      amountPaid: p.amountPaid != null ? p.amountPaid : (p.feeAmount != null ? p.feeAmount : old.fee_amount),
      startDate: startDate,
      paymentMethod: p.paymentMethod || old.payment_method,
      notes: p.notes || "Renewal",
    });
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function updateSubscriptionStatus_(subscriptionId, status) {
  ensureMembershipSheets_();
  const allowed = ["ACTIVE", "CANCELLED"];
  const st = String(status || "").toUpperCase();
  if (allowed.indexOf(st) === -1) return { ok: false, message: "Invalid status." };
  const sheet = getOrCreateSheet_(MEMBER_SUBSCRIPTIONS_SHEET_NAME, ["subscription_id", "member_id", "plan_name", "duration_months", "duration_days", "start_date", "expiry_date", "fee_amount", "amount_paid", "payment_status", "status", "payment_method", "notes", "created_at", "updated_at"]);
  const t = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
  const i = findRowByField_(t, "subscription_id", subscriptionId);
  if (i === -1) return { ok: false, message: "Subscription not found." };
  const finalStatus = st === "CANCELLED" ? "CANCELLED" : deriveSubscriptionStatus_(t.rows[i][colIndex_(t.headers, "expiry_date")]);
  sheet.getRange(i + 2, colIndex_(t.headers, "status") + 1).setValue(finalStatus);
  sheet.getRange(i + 2, colIndex_(t.headers, "updated_at") + 1).setValue(istNow_());
  return { ok: true, message: "Subscription status updated to " + finalStatus + "." };
}

function createAdmission_(payload) {
  ensureDatabaseMigrated2027_();
  ensureMembershipSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const fullName = String(payload.fullName || payload.name || "").trim();
    const mobile = normalizeMobile_(payload.mobile || payload.phone);
    const email = normalizeEmail_(payload.email);
    if (!fullName) return { ok: false, message: "Full name is required." };
    if (!mobile) return { ok: false, message: "Mobile number is required." };
    const accepted = payload.liabilityAccepted === true || String(payload.liabilityAccepted) === "true";
    if (!accepted) return { ok: false, message: "Liability waiver must be accepted." };
    const emName = String(payload.emergencyContactName || "").trim();
    const emPhone = normalizeMobile_(payload.emergencyContactPhone);
    if (!emName || !emPhone) return { ok: false, message: "Emergency contact name and phone are required." };

    const member = upsertMember_({ fullName: fullName, email: email, mobile: mobile, fitnessGoal: payload.fitnessGoal || payload.goal || "General Fitness" });
    const membersSheet = getOrCreateSheet_(MEMBERS_SHEET_NAME, ["member_id", "full_name", "mobile", "email", "joining_date", "fitness_goal", "member_status", "digital_portal_enabled", "email_verified", "email_notifications_enabled", "created_at", "updated_at"]);
    const mt = getTable_(MEMBERS_SHEET_NAME);
    const mi = findRowByField_(mt, "member_id", member.memberId);
    const joiningDate = String(payload.joiningDate || ymdNowIst_());
    if (mi !== -1) {
      membersSheet.getRange(mi + 2, colIndex_(mt.headers, "joining_date") + 1).setValue(joiningDate);
      membersSheet.getRange(mi + 2, colIndex_(mt.headers, "member_status") + 1).setValue("ACTIVE");
      membersSheet.getRange(mi + 2, colIndex_(mt.headers, "updated_at") + 1).setValue(istNow_());
    }

    const admSheet = getOrCreateSheet_(ADMISSIONS_SHEET_NAME, ["admission_id", "member_id", "full_name", "mobile", "email", "dob", "gender", "address", "fitness_goal", "joining_date", "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relation", "health_info", "liability_accepted", "liability_accepted_at", "admission_date", "created_at"]);
    const admissionId = nextSequentialId_(admSheet, 1, "LU-ADM-", 5);
    const now = istNow_();
    admSheet.appendRow([admissionId, member.memberId, fullName, mobile, email, String(payload.dob || ""), String(payload.gender || ""), String(payload.address || ""), String(payload.fitnessGoal || payload.goal || ""), joiningDate, emName, emPhone, String(payload.emergencyContactRelation || ""), String(payload.healthInfo || ""), "true", now, String(payload.admissionDate || ymdNowIst_()), now]);

    let subscription = null;
    if (payload.plan && (payload.plan.planName || payload.plan.packageId || payload.plan.durationMonths || payload.plan.durationDays)) {
      const subRes = createMemberSubscriptionCore_(Object.assign({}, payload.plan, { memberId: member.memberId, startDate: payload.plan.startDate || joiningDate }));
      if (subRes.ok) subscription = subRes;
    }

    return { ok: true, admissionId: admissionId, memberId: member.memberId, subscription: subscription };
  } catch (err) {
    return { ok: false, message: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function listAdmissions_() {
  ensureMembershipSheets_();
  const t = getTable_(ADMISSIONS_SHEET_NAME);
  const items = t.rows.map(function (r) { return rowToObj_(t.headers, r); });
  items.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
  return { ok: true, admissions: items };
}

function normalizePipelineStage_(v) {
  const s = String(v || "").trim().toUpperCase().replace(/\s+/g, "_");
  if (s === "ON_BREAK" || s === "BREAK" || s === "PAUSED") return "ON_BREAK";
  if (s === "DISCONTINUED" || s === "INACTIVE" || s === "LEFT") return "DISCONTINUED";
  return "ACTIVE";
}

function updateMemberPipeline_(memberId, stage) {
  ensureMembershipSheets_();
  if (!memberId) return { ok: false, message: "Member ID is required." };
  const st = normalizePipelineStage_(stage);
  const sheet = getOrCreateSheet_(MEMBERS_SHEET_NAME, ["member_id", "full_name", "mobile", "email", "joining_date", "fitness_goal", "member_status", "digital_portal_enabled", "email_verified", "email_notifications_enabled", "created_at", "updated_at"]);
  const t = getTable_(MEMBERS_SHEET_NAME);
  const i = findRowByField_(t, "member_id", memberId);
  if (i === -1) return { ok: false, message: "Member not found." };
  sheet.getRange(i + 2, colIndex_(t.headers, "member_status") + 1).setValue(st);
  sheet.getRange(i + 2, colIndex_(t.headers, "updated_at") + 1).setValue(istNow_());
  appendAuditLog_("admin", "admin", "UPDATE_MEMBER_PIPELINE", "Member", memberId, String(t.rows[i][colIndex_(t.headers, "member_status")]), st, "");
  return { ok: true, message: "Pipeline updated to " + st + "." };
}

function listMemberSubscriptions_() {
  ensureMembershipSheets_();
  refreshSubscriptionStatuses_();
  const st = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
  const mt = getTable_(MEMBERS_SHEET_NAME);
  const memberById = {};
  for (var j = 0; j < mt.rows.length; j++) {
    const m = rowToObj_(mt.headers, mt.rows[j]);
    memberById[String(m.member_id)] = m;
  }
  const subs = st.rows.map(function (r) {
    const obj = rowToObj_(st.headers, r);
    const m = memberById[String(obj.member_id)] || {};
    obj.member_name = m.full_name || "";
    obj.mobile = m.mobile || "";
    obj.email = m.email || "";
    obj.days_left = obj.status === "CANCELLED" ? null : daysLeftUntil_(obj.expiry_date);
    return obj;
  });
  subs.sort(function (a, b) { return String(a.expiry_date).localeCompare(String(b.expiry_date)); });
  return { ok: true, subscriptions: subs };
}

function listMembershipPipeline_() {
  ensureMembershipSheets_();
  refreshSubscriptionStatuses_();
  const mt = getTable_(MEMBERS_SHEET_NAME);
  const st = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
  const at = getTable_(ADMISSIONS_SHEET_NAME);

  const admissionsByMember = {};
  for (var a = 0; a < at.rows.length; a++) {
    const adm = rowToObj_(at.headers, at.rows[a]);
    admissionsByMember[String(adm.member_id)] = adm; // latest wins
  }
  const subsByMember = {};
  for (var s = 0; s < st.rows.length; s++) {
    const sub = rowToObj_(st.headers, st.rows[s]);
    const key = String(sub.member_id);
    if (!subsByMember[key] || String(sub.expiry_date) > String(subsByMember[key].expiry_date)) {
      subsByMember[key] = sub;
    }
  }

  const members = mt.rows.map(function (r) {
    const m = rowToObj_(mt.headers, r);
    const adm = admissionsByMember[String(m.member_id)] || {};
    const sub = subsByMember[String(m.member_id)] || null;
    return {
      member_id: m.member_id,
      full_name: m.full_name,
      mobile: m.mobile,
      email: m.email,
      joining_date: m.joining_date,
      fitness_goal: m.fitness_goal,
      pipeline_status: normalizePipelineStage_(m.member_status),
      emergency_contact_name: adm.emergency_contact_name || "",
      emergency_contact_phone: adm.emergency_contact_phone || "",
      liability_accepted: adm.liability_accepted || "",
      subscription_id: sub ? sub.subscription_id : "",
      plan_name: sub ? sub.plan_name : "",
      start_date: sub ? sub.start_date : "",
      expiry_date: sub ? sub.expiry_date : "",
      subscription_status: sub ? sub.status : "",
      payment_status: sub ? sub.payment_status : "",
      fee_amount: sub ? sub.fee_amount : "",
      amount_paid: sub ? sub.amount_paid : "",
      days_left: sub && sub.status !== "CANCELLED" ? daysLeftUntil_(sub.expiry_date) : "",
    };
  });
  return { ok: true, members: members };
}

function getMembershipSummary_() {
  ensureMembershipSheets_();
  refreshSubscriptionStatuses_();
  const st = getTable_(MEMBER_SUBSCRIPTIONS_SHEET_NAME);
  const mt = getTable_(MEMBERS_SHEET_NAME);
  let activeSubs = 0, expiringSoon = 0, expired = 0, collected = 0, outstanding = 0;
  for (var i = 0; i < st.rows.length; i++) {
    const sub = rowToObj_(st.headers, st.rows[i]);
    const status = String(sub.status || "").toUpperCase();
    if (status === "ACTIVE") activeSubs++;
    else if (status === "EXPIRING_SOON") { activeSubs++; expiringSoon++; }
    else if (status === "EXPIRED") expired++;
    collected += Number(sub.amount_paid || 0);
    outstanding += Math.max(0, Number(sub.fee_amount || 0) - Number(sub.amount_paid || 0));
  }
  let activeMembers = 0, onBreak = 0, discontinued = 0;
  for (var j = 0; j < mt.rows.length; j++) {
    const stage = normalizePipelineStage_(mt.rows[j][colIndex_(mt.headers, "member_status")]);
    if (stage === "ON_BREAK") onBreak++;
    else if (stage === "DISCONTINUED") discontinued++;
    else activeMembers++;
  }
  return { ok: true, activeSubscriptions: activeSubs, expiringSoon: expiringSoon, expiredSubscriptions: expired, totalCollected: collected, outstanding: outstanding, activeMembers: activeMembers, onBreak: onBreak, discontinued: discontinued };
}

// ==================== FULL DATA EXPORT (FOR MIGRATION) ====================
function exportAllData_(secret) {
  const props = PropertiesService.getScriptProperties();
  const expected = props.getProperty("EXPORT_SECRET");
  if (!expected) return { ok: false, message: "EXPORT_SECRET script property is not set." };
  if (String(secret || "") !== String(expected)) return { ok: false, message: "Unauthorized." };

  const ss = getSpreadsheet_();
  const skip = {
    "Admin Credentials": true,
    "Admin Users": true,
    "Admin OTPs": true,
    "Auth_OTP": true,
    "User_Sessions": true,
    "Idempotency_Keys": true,
  };
  const out = {};
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i];
    const name = sheet.getName();
    if (skip[name]) continue;
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) {
      out[name] = { headers: [], rows: [] };
      continue;
    }
    const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    const headers = values[0].map(function (h, idx) { return String(h || "").trim() || ("col_" + idx); });
    const rows = [];
    for (let r = 1; r < values.length; r++) {
      const obj = {};
      const rowKey = headers[0] ? String(values[r][0] || "") : "";
      for (let c = 0; c < headers.length; c++) {
        let v = values[r][c];
        if (v instanceof Date) v = Utilities.formatDate(v, "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
        if (name === "CMS" && rowKey === "emailSettings" && headers[c] === "value") {
          try {
            const parsed = JSON.parse(String(v || "{}"));
            if (parsed && typeof parsed === "object" && parsed.password) parsed.password = "***REDACTED***";
            v = JSON.stringify(parsed);
          } catch (err) { /* leave as-is */ }
        }
        obj[headers[c]] = v === null || v === undefined ? "" : v;
      }
      rows.push(obj);
    }
    out[name] = { headers: headers, rows: rows };
  }
  return { ok: true, exportedAt: new Date().toISOString(), sheets: out };
}
