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
        adminNotifyEmails: [],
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
