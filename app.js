(() => {
  "use strict";

  const STORAGE_KEY = "alfiyya-hr-v1";
  const AUTH_KEY = "alfiyya-hr-manager-auth-v1";
  const SESSION_KEY = "alfiyya-hr-manager-session-v1";
  const AUTH_ITERATIONS = 150000;
  const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const PAGE_NAMES = {
    dashboard: "الرئيسية", employees: "الموظفون", attendance: "الحضور والانصراف",
    leaves: "الإجازات", payroll: "الرواتب", reports: "التقارير", settings: "الإعدادات"
  };
  const SEED_EMPLOYEES = [
    { id: "emp-1", name: "شادي ذياب", role: "موظف", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "شذ" },
    { id: "emp-2", name: "محمد أبو رياش", role: "موظف", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "مأ" },
    { id: "emp-3", name: "إبراهيم زيدان", role: "موظف", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "إز" },
    { id: "emp-4", name: "ملاك حبوب", role: "موظفة", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "مح" },
    { id: "emp-5", name: "لبنى حبوب", role: "موظفة", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "لح" },
    { id: "emp-6", name: "رغد العابد", role: "موظفة", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "رع" },
    { id: "emp-7", name: "حسونة العابد", role: "المدير العام", phone: "", email: "", salary: null, hourlyRate: null, status: "active", initials: "حع" }
  ];
  const DEFAULT_SCHEDULE = {
    0: { start: "08:30", end: "17:30" }, 1: { start: "08:30", end: "17:30" },
    2: { start: "08:30", end: "17:30" }, 3: { start: "08:30", end: "17:30" },
    4: { start: "08:30", end: "14:30" }, 5: null, 6: { start: "08:30", end: "17:30" }
  };
  const pageContent = document.getElementById("pageContent");
  let state = loadState();
  let currentPage = "dashboard";
  let payrollMonthView = null;
  let reportMonthView = null;

  function initialState() {
    return {
      employees: SEED_EMPLOYEES.map(employee => ({ ...employee })),
      attendance: [], leaves: [], payroll: [],
      settings: {
        company: "الشركة الألفية للخدمات الضريبية والمحاسبية",
        city: "عمّان، الأردن", currency: "دينار أردني", overtimeEnabled: true, overtimeMultiplier: 1.5,
        employeeInsuranceRate: 7.5, employerInsuranceRate: 14.25,
        schedule: structuredClone(DEFAULT_SCHEDULE)
      }
    };
  }

  function monthEnd(month) {
    const [year, value] = month.split("-").map(Number);
    return `${month}-${String(new Date(year, value, 0).getDate()).padStart(2, "0")}`;
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return initialState();
      const parsed = JSON.parse(saved);
      const defaults = initialState();
      const normalized = {
        employees: Array.isArray(parsed.employees) ? parsed.employees : defaults.employees,
        attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
        leaves: Array.isArray(parsed.leaves) ? parsed.leaves : [],
        payroll: Array.isArray(parsed.payroll) ? parsed.payroll : [],
        settings: { ...defaults.settings, ...(parsed.settings || {}), schedule: { ...defaults.settings.schedule, ...((parsed.settings || {}).schedule || {}) } }
      };
      normalizeOvertimeState(normalized);
      return normalized;
    } catch (error) {
      console.error("تعذر تحميل بيانات الموارد البشرية المحفوظة", error);
      return initialState();
    }
  }

  function normalizeOvertimeState(target) {
    if (target.settings.overtimeEnabled === undefined) target.settings.overtimeEnabled = true;
    if (target.settings.overtimeEnabled) return;
    target.payroll.forEach(pay => {
      if (!pay.overtimeDisabledSnapshot) {
        pay.overtimeDisabledSnapshot = {
          overtimeHours: pay.overtimeHours,
          overtimePay: pay.overtimePay
        };
      }
      pay.overtimeHours = 0;
      pay.overtimePay = 0;
      pay.netPay = roundMoney((Number(pay.baseSalary) || 0) - (Number(pay.employeeInsurance) || 0) - (Number(pay.incomeTax) || 0) - (Number(pay.otherDeductions) || 0));
    });
  }

  function saveState(nextState = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      return true;
    } catch (error) {
      console.error("تعذر حفظ بيانات الموارد البشرية", error);
      toast("تعذر حفظ البيانات على هذا الجهاز. تحقق من مساحة التخزين.", true);
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function formatDate(date) {
    if (!date) return "—";
    return new Intl.DateTimeFormat("ar-JO", { year: "numeric", month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00`));
  }

  function money(amount) {
    return `${new Intl.NumberFormat("ar-JO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0)} ${escapeHtml(state.settings.currency || "دينار أردني")}`;
  }

  function employeeById(id) {
    return state.employees.find(employee => employee.id === id);
  }

  function initials(name) {
    return String(name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("");
  }

  function hoursBetween(start, end) {
    if (!start || !end) return 0;
    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    return Math.max(0, (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60);
  }

  function overtimeHours(record) {
    if (!state.settings.overtimeEnabled) return 0;
    if (Number.isFinite(record.overtimeHours)) return record.overtimeHours;
    return calculateOvertime(record);
  }

  function calculateOvertime(record) {
    const schedule = state.settings.schedule[new Date(`${record.date}T12:00:00`).getDay()];
    if (!schedule || !record.checkOut) return 0;
    const extra = hoursBetween(schedule.end, record.checkOut);
    return Math.round(extra * 100) / 100;
  }

  function monthKey(date) {
    return String(date || "").slice(0, 7);
  }

  function currentMonth() {
    return todayISO().slice(0, 7);
  }

  function toast(message, error = false) {
    const region = document.getElementById("toastRegion");
    const item = document.createElement("div");
    item.className = `toast${error ? " error" : ""}`;
    item.textContent = message;
    region.appendChild(item);
    window.setTimeout(() => item.remove(), 3200);
  }

  function authTemplate(isSetup, message = "") {
    const formTitle = isSetup ? "إنشاء كلمة مرور المدير" : "تسجيل دخول المدير";
    return `<section class="auth-card" aria-labelledby="authTitle">
      <div class="auth-brand"><span class="brand-mark">أ</span><span><strong>الشركة الألفية</strong><small>للخدمات الضريبية والمحاسبية</small></span></div>
      <h1 id="authTitle">${formTitle}</h1>
      <p>${isSetup ? "أنشئ كلمة مرور لحساب المدير العام. لن تُحفظ كلمة المرور نفسها." : "أدخل كلمة مرور المدير العام للمتابعة."}</p>
      <div class="auth-user">حسونة العابد<small>المدير العام · الحساب الوحيد في هذه النسخة</small></div>
      <form id="authForm" data-setup="${isSetup}">
        <div class="field"><label for="authPassword">${isSetup ? "كلمة المرور (10 أحرف على الأقل)" : "كلمة المرور"}</label><input class="input" type="password" id="authPassword" name="password" autocomplete="${isSetup ? "new-password" : "current-password"}" minlength="${isSetup ? 10 : 1}" required></div>
        ${isSetup ? `<div class="field section-spacer"><label for="authConfirm">تأكيد كلمة المرور</label><input class="input" type="password" id="authConfirm" name="confirm" autocomplete="new-password" minlength="10" required></div>` : ""}
        <button class="btn btn-primary section-spacer" type="submit" style="width:100%">${isSetup ? "حفظ كلمة المرور والدخول" : "تسجيل الدخول"}</button>
        <div class="auth-error" id="authError" role="alert">${escapeHtml(message)}</div>
      </form>
      <div class="auth-footnote">هذا قفل محلي للتجربة على هذا المتصفح، وليس نظام حماية خادميًا. لا تستخدمه لحماية بيانات حساسة أو على جهاز مشترك.</div>
    </section>`;
  }

  function encodeBase64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }

  async function passwordDigest(password, salt) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: AUTH_ITERATIONS, hash: "SHA-256" }, material, 256);
    return encodeBase64(bits);
  }

  function showAuth(message = "") {
    const screen = document.getElementById("authScreen");
    let isSetup = true;
    try { isSetup = !localStorage.getItem(AUTH_KEY); }
    catch (error) { console.error("تعذر قراءة إعدادات الدخول", error); message = "تعذرت قراءة إعدادات الدخول من تخزين المتصفح."; }
    screen.innerHTML = authTemplate(isSetup, message);
    screen.hidden = false;
    document.getElementById("authForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form).entries());
      const errorBox = document.getElementById("authError");
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        if (!crypto?.subtle) throw new Error("التشفير غير متاح؛ افتح التطبيق عبر خادم محلي باستخدام تعليمات README.");
        if (form.dataset.setup === "true") {
          if (data.password !== data.confirm) throw new Error("كلمتا المرور غير متطابقتين.");
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const digest = await passwordDigest(data.password, salt);
          localStorage.setItem(AUTH_KEY, JSON.stringify({ salt: encodeBase64(salt), digest, iterations: AUTH_ITERATIONS }));
        } else {
          const stored = JSON.parse(localStorage.getItem(AUTH_KEY));
          const saltBytes = Uint8Array.from(atob(stored.salt), character => character.charCodeAt(0));
          const digest = await passwordDigest(data.password, saltBytes);
          if (digest !== stored.digest) throw new Error("كلمة المرور غير صحيحة.");
        }
        try { sessionStorage.setItem(SESSION_KEY, "1"); } catch (error) { console.error("تعذر حفظ جلسة المدير", error); }
        document.getElementById("authScreen").hidden = true;
      } catch (error) {
        console.error("تعذر إكمال تسجيل الدخول", error);
        errorBox.textContent = error.message || "تعذر تسجيل الدخول.";
        submit.disabled = false;
      }
    });
  }

  function heading(title, description, actions = "") {
    return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div><div class="heading-actions">${actions}</div></div>`;
  }

  function employeeOption(employee) {
    return `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)}</option>`;
  }

  function avatar(employee, small = false) {
    return `<span class="avatar ${small ? "avatar-table" : ""}">${escapeHtml(employee.initials || initials(employee.name))}</span>`;
  }

  function statusBadge(status, labels) {
    const label = labels[status] || status;
    const kind = status === "active" || status === "approved" || status === "paid" ? "" :
      status === "pending" ? " badge-warning" :
      status === "rejected" || status === "absent" ? " badge-danger" : " badge-neutral";
    return `<span class="badge${kind}">${escapeHtml(label)}</span>`;
  }

  function scheduleRows() {
    return [6, 0, 1, 2, 3, 4, 5].map(day => {
      const schedule = state.settings.schedule[day];
      return `<div class="schedule-row"><span class="schedule-day">${DAY_NAMES[day]}</span><span class="schedule-time">${schedule ? `${escapeHtml(schedule.start)} — ${escapeHtml(schedule.end)}` : "عطلة أسبوعية"}</span></div>`;
    }).join("");
  }

  function renderDashboard() {
    const active = state.employees.filter(employee => employee.status === "active");
    const today = todayISO();
    const activeIds = new Set(active.map(employee => employee.id));
    const attendanceToday = state.attendance.filter(record => record.date === today && activeIds.has(record.employeeId));
    const present = attendanceToday.length;
    const pendingLeaves = state.leaves.filter(leave => leave.status === "pending");
    const currentPayroll = state.payroll.filter(pay => pay.month === currentMonth());
    const latestAttendance = [...state.attendance].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const attendanceRows = latestAttendance.length ? latestAttendance.map(record => {
      const employee = employeeById(record.employeeId);
      return `<tr><td><div class="employee-cell">${employee ? avatar(employee, true) : ""}<span><strong>${escapeHtml(employee?.name || "موظف محذوف")}</strong><small>${escapeHtml(employee?.role || "")}</small></span></div></td><td>${formatDate(record.date)}</td><td>${escapeHtml(record.checkIn || "—")}</td><td>${escapeHtml(record.checkOut || "—")}</td><td>${overtimeHours(record).toFixed(2)} س</td></tr>`;
    }).join("") : `<tr><td colspan="5"><div class="empty-state">لا توجد سجلات حضور بعد</div></td></tr>`;
    return `${heading("مرحباً بك، حسونة العابد", "نظرة عامة على فريق الشركة وحركة العمل اليوم.", `<button class="btn btn-primary" data-action="go-attendance">＋ تسجيل حضور</button>`)}
      <div class="stats-grid">
        <article class="card stat-card"><span class="stat-icon">♙</span><div><div class="stat-label">إجمالي الموظفين</div><div class="stat-value">${active.length}</div><div class="stat-note">موظف على رأس عمله</div></div></article>
        <article class="card stat-card"><span class="stat-icon teal">◷</span><div><div class="stat-label">حضور اليوم</div><div class="stat-value">${present}<small style="font-size:12px;color:#91a0ae;font-weight:400"> / ${active.length}</small></div><div class="stat-note">${formatDate(today)}</div></div></article>
        <article class="card stat-card"><span class="stat-icon amber">▤</span><div><div class="stat-label">طلبات إجازة معلقة</div><div class="stat-value">${pendingLeaves.length}</div><div class="stat-note">بانتظار قرار المدير</div></div></article>
        <article class="card stat-card"><span class="stat-icon purple">د.ا</span><div><div class="stat-label">مسيرات هذا الشهر</div><div class="stat-value">${currentPayroll.length}</div><div class="stat-note">كشف راتب مُعدّ</div></div></article>
      </div>
      <div class="dashboard-grid">
        <section class="card"><div class="card-header"><div><h2 class="card-title">سجل الحضور الأخير</h2><div class="card-subtitle">أحدث حركات تسجيل الدوام</div></div><button class="text-link" data-page="attendance">عرض سجل الحضور ←</button></div><div class="table-wrap"><table><thead><tr><th>الموظف</th><th>التاريخ</th><th>الحضور</th><th>الانصراف</th><th>الإضافي</th></tr></thead><tbody>${attendanceRows}</tbody></table></div></section>
        <section class="card"><div class="card-header"><div><h2 class="card-title">جدول الدوام الأسبوعي</h2><div class="card-subtitle">ساعات العمل المعتمدة للشركة</div></div><button class="text-link" data-page="settings">تعديل</button></div><div class="card-body"><div class="schedule-list">${scheduleRows()}</div></div></section>
      </div>`;
  }

  function renderEmployees() {
    const employees = state.employees;
    return `${heading("إدارة الموظفين", "ملفات الفريق الوظيفية والرواتب الأساسية.", `<button class="btn btn-primary" data-action="add-employee">＋ إضافة موظف</button>`)}
      <section class="card">
        <div class="toolbar"><div class="toolbar-group"><input class="input search-input" id="employeeSearch" placeholder="ابحث عن موظف..." aria-label="ابحث عن موظف"><select class="select filter-select" id="employeeStatus"><option value="">كل الحالات</option><option value="active">على رأس العمل</option><option value="inactive">غير نشط</option></select></div><span class="card-subtitle">عدد الموظفين: ${employees.length}</span></div>
        <div class="table-wrap"><table><thead><tr><th>الموظف</th><th>المسمى الوظيفي</th><th>رقم الهاتف</th><th>الراتب الشهري</th><th>أجر الساعة</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody id="employeeRows">${employeeTableRows(employees)}</tbody></table></div>
      </section>
      <p class="card-subtitle section-spacer">تُدخل الرواتب الشهرية وأجور الساعات بشكل مستقل، ولا يُستنتج أحدهما من الآخر.</p>`;
  }

  function employeeTableRows(employees) {
    if (!employees.length) return `<tr><td colspan="7"><div class="empty-state">لا يوجد موظفون مطابقون للبحث</div></td></tr>`;
    return employees.map(employee => `<tr>
      <td><div class="employee-cell">${avatar(employee, true)}<span><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.email || "لا يوجد بريد إلكتروني")}</small></span></div></td>
      <td>${escapeHtml(employee.role || "—")}</td><td>${escapeHtml(employee.phone || "—")}</td>
      <td><span class="money">${employee.salary != null ? money(employee.salary) : "غير محدد"}</span></td>
      <td><span class="money">${employee.hourlyRate != null ? money(employee.hourlyRate) : "غير محدد"}</span></td>
      <td>${statusBadge(employee.status, { active: "على رأس العمل", inactive: "غير نشط" })}</td>
      <td><div class="table-actions"><button class="link-button" data-action="edit-employee" data-id="${escapeHtml(employee.id)}">تعديل</button><button class="link-button danger" data-action="delete-employee" data-id="${escapeHtml(employee.id)}">حذف</button></div></td>
    </tr>`).join("");
  }

  function renderAttendance() {
    const records = [...state.attendance].sort((a, b) => b.date.localeCompare(a.date));
    const rows = records.length ? records.map(record => {
      const employee = employeeById(record.employeeId);
      const ot = overtimeHours(record);
      return `<tr><td><div class="employee-cell">${employee ? avatar(employee, true) : ""}<span><strong>${escapeHtml(employee?.name || "موظف محذوف")}</strong><small>${escapeHtml(employee?.role || "")}</small></span></div></td><td>${formatDate(record.date)}</td><td>${escapeHtml(record.checkIn || "—")}</td><td>${escapeHtml(record.checkOut || "—")}</td><td>${ot.toFixed(2)} ساعة</td><td>${record.note ? escapeHtml(record.note) : "—"}</td><td><div class="table-actions"><button class="link-button" data-action="edit-attendance" data-id="${escapeHtml(record.id)}">تعديل</button><button class="link-button danger" data-action="delete-attendance" data-id="${escapeHtml(record.id)}">حذف</button></div></td></tr>`;
    }).join("") : `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">◷</div>لا توجد سجلات حضور. أضف أول سجل من النموذج أعلاه.</div></td></tr>`;
    return `${heading("الحضور والانصراف", "سجّل أوقات الحضور الفعلية، ويُحتسب الإضافي بعد نهاية الدوام حسب يوم العمل.", `<button class="btn btn-secondary" data-action="export-attendance">↓ تصدير CSV</button>`)}
      <section class="card">
        <form class="inline-form" id="attendanceForm">
          <div class="field"><label for="attendanceEmployee">الموظف</label><select class="select" id="attendanceEmployee" name="employeeId" required>${state.employees.filter(e => e.status === "active").map(employeeOption).join("")}</select></div>
          <div class="field"><label for="attendanceDate">التاريخ</label><input class="input" type="date" id="attendanceDate" name="date" value="${todayISO()}" required></div>
          <div class="field"><label for="checkIn">وقت الحضور</label><input class="input" type="time" id="checkIn" name="checkIn" value="08:30"></div>
          <div class="field"><label for="checkOut">وقت الانصراف</label><input class="input" type="time" id="checkOut" name="checkOut"></div>
          <div class="field"><label for="attendanceNote">ملاحظة</label><input class="input" id="attendanceNote" name="note" placeholder="اختياري"></div>
          <button class="btn btn-primary" type="submit">＋ تسجيل</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>الموظف</th><th>التاريخ</th><th>الحضور</th><th>الانصراف</th><th>الإضافي المحتسب</th><th>ملاحظة</th><th>إجراء</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="summary-strip"><span>${state.settings.overtimeEnabled ? "الإضافي يبدأ بعد نهاية الدوام الرسمي حسب اليوم." : "احتساب الإضافي معطّل؛ السجلات السابقة محفوظة دون احتساب حالي."}</span><span>المضاعف: <strong>${state.settings.overtimeMultiplier}×</strong> أجر الساعة العادي</span></div>
      </section>`;
  }

  function renderLeaves() {
    const leaves = [...state.leaves].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const rows = leaves.length ? leaves.map(leave => {
      const employee = employeeById(leave.employeeId);
      const action = leave.status === "pending" ? `<button class="link-button" data-action="approve-leave" data-id="${escapeHtml(leave.id)}">موافقة</button><button class="link-button danger" data-action="reject-leave" data-id="${escapeHtml(leave.id)}">رفض</button>` : "—";
      return `<tr><td>${escapeHtml(employee?.name || "موظف محذوف")}</td><td>${escapeHtml(leave.type)}</td><td>${formatDate(leave.from)}</td><td>${formatDate(leave.to)}</td><td>${leaveDays(leave.from, leave.to)} يوم</td><td>${escapeHtml(leave.note || "—")}</td><td>${statusBadge(leave.status, { pending: "قيد المراجعة", approved: "موافق عليها", rejected: "مرفوضة" })}</td><td><div class="table-actions">${action}<button class="link-button danger" data-action="delete-leave" data-id="${escapeHtml(leave.id)}">حذف</button></div></td></tr>`;
    }).join("") : `<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">▤</div>لا توجد طلبات إجازة مسجلة</div></td></tr>`;
    return `${heading("إدارة الإجازات", "تسجيل طلبات الإجازة ومراجعتها من المدير العام.", `<button class="btn btn-primary" data-action="add-leave">＋ طلب إجازة</button>`)}
      <section class="card"><div class="toolbar"><span class="card-subtitle">إجمالي الطلبات: ${leaves.length}</span><span class="card-subtitle">المعلقة: ${state.leaves.filter(item => item.status === "pending").length}</span></div><div class="table-wrap"><table><thead><tr><th>الموظف</th><th>نوع الإجازة</th><th>من</th><th>إلى</th><th>المدة</th><th>ملاحظة</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function leaveDays(from, to) {
    if (!from || !to) return 0;
    const days = Math.floor((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000) + 1;
    return Math.max(0, days);
  }

  function renderPayroll() {
    const months = [...new Set(state.payroll.map(pay => pay.month))].sort().reverse();
    const selectedMonth = payrollMonthView || document.getElementById("payrollMonthFilter")?.value || currentMonth();
    const rows = state.payroll.filter(pay => pay.month === selectedMonth).map(pay => {
      const employee = employeeById(pay.employeeId);
      return `<tr><td>${escapeHtml(employee?.name || "موظف محذوف")}</td><td><span class="money">${money(pay.baseSalary)}</span></td><td>${pay.overtimeHours.toFixed(2)} س</td><td><span class="money">${money(pay.overtimePay)}</span></td><td><span class="money">${money(pay.employeeInsurance)}</span></td><td><span class="money">${money(pay.incomeTax + pay.otherDeductions)}</span></td><td><strong class="money">${money(pay.netPay)}</strong></td><td>${statusBadge(pay.status, { paid: "مدفوع", pending: "غير مدفوع" })}</td><td><div class="table-actions"><button class="link-button" data-action="edit-payroll" data-id="${escapeHtml(pay.id)}">تعديل</button>${pay.status === "pending" ? `<button class="link-button" data-action="mark-paid" data-id="${escapeHtml(pay.id)}">تأكيد الدفع</button>` : ""}<button class="link-button danger" data-action="delete-payroll" data-id="${escapeHtml(pay.id)}">حذف</button></div></td></tr>`;
    }).join("") || `<tr><td colspan="9"><div class="empty-state">لا يوجد مسير رواتب لهذا الشهر. أنشئ المسير لإضافة الموظفين.</div></td></tr>`;
    const monthTotal = state.payroll.filter(pay => pay.month === selectedMonth).reduce((sum, pay) => sum + pay.netPay, 0);
    const otHours = state.payroll.filter(pay => pay.month === selectedMonth).reduce((sum, pay) => sum + pay.overtimeHours, 0);
    return `${heading("مسير الرواتب", "احسب الإضافي والتأمينات، وأدخل ضريبة الدخل والاقتطاعات يدويًا.", `<button class="btn btn-secondary" data-action="export-payroll">↓ تصدير CSV</button>`)}
      <section class="card">
        <form class="inline-form" id="payrollForm">
          <div class="field"><label for="payrollMonth">الشهر</label><input class="input" type="month" id="payrollMonth" name="month" value="${selectedMonth}" required></div>
          <button class="btn btn-primary" type="submit">＋ إنشاء مسير الشهر</button>
          <span class="card-subtitle">يُنشأ سجل لكل موظف نشط لم يسبق إدراجه في الشهر.</span>
        </form>
        <div class="toolbar"><div class="toolbar-group"><label for="payrollMonthFilter" class="card-subtitle">عرض الشهر:</label><select class="select filter-select" id="payrollMonthFilter">${(months.includes(currentMonth()) ? months : [currentMonth(), ...months]).map(month => `<option value="${escapeHtml(month)}" ${month === selectedMonth ? "selected" : ""}>${monthLabel(month)}</option>`).join("")}</select></div><span class="card-subtitle">عدد السجلات: ${state.payroll.filter(pay => pay.month === selectedMonth).length}</span></div>
        <div class="table-wrap"><table><thead><tr><th>الموظف</th><th>الراتب الأساسي</th><th>ساعات إضافية</th><th>بدل إضافي</th><th>ضمان الموظف</th><th>ضريبة وخصومات</th><th>صافي الراتب</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="summary-strip"><span>إجمالي صافي الرواتب: <strong>${money(monthTotal)}</strong></span><span>ساعات إضافية: <strong>${otHours.toFixed(2)}</strong></span><span>ضريبة الدخل والاقتطاعات الأخرى تُدخل يدويًا.</span></div>
      </section>
      <div class="form-note section-spacer">احتساب الضمان في المسير: 7.5% على الموظف و14.25% على الشركة، ويُحسب حاليًا على الراتب الأساسي المُدخل. مساهمة الشركة تكلفة إضافية لا تُخصم من صافي الموظف. راجع أساس الاحتساب وفق سياسة الشركة قبل اعتماد المسير.</div>`;
  }

  function monthLabel(month) {
    if (!month) return "";
    const [year, value] = month.split("-").map(Number);
    return new Intl.DateTimeFormat("ar-JO", { month: "long", year: "numeric" }).format(new Date(year, value - 1, 1));
  }

  function renderReports() {
    const month = reportMonthView || currentMonth();
    const monthAttendance = state.attendance.filter(record => monthKey(record.date) === month);
    const overtime = monthAttendance.reduce((sum, record) => sum + overtimeHours(record), 0);
    const monthLeaves = state.leaves.filter(leave => leave.from <= monthEnd(month) && leave.to >= `${month}-01`);
    const paidLeaveDays = monthLeaves.filter(leave => leave.status === "approved").reduce((sum, leave) => sum + leaveDays(
      leave.from < `${month}-01` ? `${month}-01` : leave.from,
      leave.to > monthEnd(month) ? monthEnd(month) : leave.to
    ), 0);
    const payroll = state.payroll.filter(pay => pay.month === month);
    const netPayroll = payroll.reduce((sum, pay) => sum + pay.netPay, 0);
    return `${heading("التقارير", `ملخص مؤشرات الموارد البشرية لشهر ${monthLabel(month)}.`, `<input class="input filter-select" id="reportMonthFilter" type="month" value="${escapeHtml(month)}" aria-label="شهر التقرير"><button class="btn btn-secondary" data-action="export-report">↓ تصدير ملخص CSV</button>`)}
      <div class="report-grid">
        <article class="card report-card"><h3>الموظفون النشطون</h3><p>إجمالي الفريق على رأس العمل</p><div class="report-number">${state.employees.filter(e => e.status === "active").length} <small>موظف</small></div></article>
        <article class="card report-card"><h3>سجلات الحضور</h3><p>عدد تسجيلات الحضور في هذا الشهر</p><div class="report-number">${monthAttendance.length} <small>سجل</small></div></article>
        <article class="card report-card"><h3>الساعات الإضافية</h3><p>المحتسبة بعد نهاية الدوام الرسمي</p><div class="report-number">${overtime.toFixed(2)} <small>ساعة</small></div></article>
        <article class="card report-card"><h3>الإجازات المعتمدة</h3><p>مجموع الأيام المعتمدة</p><div class="report-number">${paidLeaveDays} <small>يوم</small></div></article>
        <article class="card report-card"><h3>صافي الرواتب</h3><p>إجمالي المسير لهذا الشهر</p><div class="report-number" style="font-size:17px">${money(netPayroll)}</div></article>
        <article class="card report-card"><h3>طلبات إجازة معلقة</h3><p>تحتاج إلى مراجعة المدير العام</p><div class="report-number">${monthLeaves.filter(leave => leave.status === "pending").length} <small>طلب</small></div></article>
      </div>
      <section class="card section-spacer"><div class="card-header"><div><h2 class="card-title">ملخص الرواتب للشهر</h2><div class="card-subtitle">${monthLabel(month)}</div></div><button class="text-link" data-page="payroll">فتح مسير الرواتب</button></div><div class="table-wrap"><table><thead><tr><th>الموظف</th><th>الراتب الأساسي</th><th>بدل إضافي</th><th>ضمان الموظف</th><th>ضمان الشركة</th><th>الصافي</th><th>الحالة</th></tr></thead><tbody>${payroll.length ? payroll.map(pay => `<tr><td>${escapeHtml(employeeById(pay.employeeId)?.name || "موظف محذوف")}</td><td>${money(pay.baseSalary)}</td><td>${money(pay.overtimePay)}</td><td>${money(pay.employeeInsurance)}</td><td>${money(pay.employerInsurance)}</td><td><strong>${money(pay.netPay)}</strong></td><td>${statusBadge(pay.status, { paid: "مدفوع", pending: "غير مدفوع" })}</td></tr>`).join("") : `<tr><td colspan="7"><div class="empty-state">أنشئ مسير رواتب لعرض تفاصيل الشهر</div></td></tr>`}</tbody></table></div></section>`;
  }

  function renderSettings() {
    const scheduleFields = [6, 0, 1, 2, 3, 4, 5].map(day => {
      const schedule = state.settings.schedule[day];
      return `<div class="workday-row"><label class="checkbox-label"><input type="checkbox" name="workday-${day}" ${schedule ? "checked" : ""}>${DAY_NAMES[day]}</label><input class="input" type="time" name="start-${day}" aria-label="بداية ${DAY_NAMES[day]}" value="${escapeHtml(schedule?.start || "")}" ${schedule ? "" : "disabled"}><input class="input" type="time" name="end-${day}" aria-label="نهاية ${DAY_NAMES[day]}" value="${escapeHtml(schedule?.end || "")}" ${schedule ? "" : "disabled"}></div>`;
    }).join("");
    return `${heading("إعدادات الشركة", "إدارة معلومات الشركة وأوقات العمل ونسب الإضافي والضمان.")}
      <div class="settings-layout">
        <section class="card settings-form"><h2>معلومات الشركة</h2>
          <form id="settingsForm"><div class="form-grid">
            <div class="field field-full"><label for="companyName">اسم الشركة</label><input class="input" id="companyName" name="company" value="${escapeHtml(state.settings.company)}" required></div>
            <div class="field"><label for="companyCity">الموقع</label><input class="input" id="companyCity" name="city" value="${escapeHtml(state.settings.city)}"></div>
            <div class="field"><label for="currency">العملة</label><input class="input" id="currency" name="currency" value="${escapeHtml(state.settings.currency)}"></div>
            <div class="field field-full"><label class="checkbox-label"><input type="checkbox" name="overtimeEnabled" ${state.settings.overtimeEnabled ? "checked" : ""}> تفعيل احتساب الإضافي</label><small class="card-subtitle">عند التعطيل تظهر ساعات الإضافي وبدله بقيمة صفر، مع حفظ السجلات السابقة دون إعادة احتساب حتى إعادة التفعيل.</small></div>
            <div class="field"><label for="overtimeMultiplier">مضاعف الإضافي</label><input class="input" id="overtimeMultiplier" name="overtimeMultiplier" type="number" step="0.05" min="1" value="${Number(state.settings.overtimeMultiplier)}" required></div>
            <div class="field"><label for="employeeInsuranceRate">ضمان الموظف (%)</label><input class="input" id="employeeInsuranceRate" name="employeeInsuranceRate" type="number" step="0.01" min="0" max="100" value="${Number(state.settings.employeeInsuranceRate)}" required></div>
            <div class="field"><label for="employerInsuranceRate">ضمان الشركة (%)</label><input class="input" id="employerInsuranceRate" name="employerInsuranceRate" type="number" step="0.01" min="0" max="100" value="${Number(state.settings.employerInsuranceRate)}" required></div>
          </div>
          <h2 class="section-spacer">أوقات العمل الأسبوعية</h2>
          <p class="card-subtitle" style="margin:0 0 12px">عطّل اليوم بتفريغ وقت البداية والنهاية. الجمعة عطلة افتراضيًا.</p>
          ${scheduleFields}
          <div class="modal-actions"><button class="btn btn-primary" type="submit">حفظ الإعدادات</button></div>
          </form>
        </section>
        <div>
          <section class="card backup-card"><h2>نسخة احتياطية</h2><p>صدّر نسخة JSON لحفظ بيانات الشركة، أو استعد نسخة سابقة على هذا الجهاز.</p><div class="toolbar-group"><button class="btn btn-secondary" data-action="backup-export">↓ تصدير البيانات</button><button class="btn btn-secondary" data-action="backup-import">↑ استعادة نسخة</button><input id="backupFile" type="file" accept="application/json,.json" hidden></div></section>
          <section class="card backup-card section-spacer"><h2>سياسة البيانات</h2><p>تُحفظ البيانات في مساحة التخزين المحلية لهذا المتصفح والجهاز فقط. لا يوجد خادم مركزي أو تسجيل دخول متعدد المستخدمين في هذه النسخة. احفظ نسخًا احتياطية بانتظام.</p></section>
          <section class="card backup-card section-spacer"><h2>تغيير كلمة مرور المدير</h2>
            <form id="managerPasswordForm">
              <div class="field"><label for="currentPassword">كلمة المرور الحالية</label><input class="input" id="currentPassword" name="currentPassword" type="password" autocomplete="current-password" required></div>
              <div class="field section-spacer"><label for="newPassword">كلمة المرور الجديدة</label><input class="input" id="newPassword" name="newPassword" type="password" minlength="10" autocomplete="new-password" required></div>
              <div class="field section-spacer"><label for="confirmPassword">تأكيد كلمة المرور</label><input class="input" id="confirmPassword" name="confirmPassword" type="password" minlength="10" autocomplete="new-password" required></div>
              <button class="btn btn-secondary section-spacer" type="submit">تحديث كلمة المرور</button>
            </form>
          </section>
        </div>
      </div>`;
  }

  function render() {
    document.getElementById("pageTitle").textContent = PAGE_NAMES[currentPage];
    document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === currentPage));
    const renderers = { dashboard: renderDashboard, employees: renderEmployees, attendance: renderAttendance, leaves: renderLeaves, payroll: renderPayroll, reports: renderReports, settings: renderSettings };
    pageContent.innerHTML = renderers[currentPage]();
  }

  function openModal(title, body) {
    document.querySelector(".modal-backdrop")?.remove();
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><header class="modal-header"><h2 id="modalTitle">${title}</h2><button class="modal-close" type="button" aria-label="إغلاق" data-action="close-modal">×</button></header>${body}</section>`;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", event => { if (event.target === backdrop) backdrop.remove(); });
    backdrop.querySelector("input,select,textarea,button")?.focus();
  }

  function employeeForm(employee = null) {
    const editing = Boolean(employee);
    const body = `<form class="modal-form" id="employeeForm"><div class="form-grid">
      <div class="field"><label for="employeeName">الاسم الكامل *</label><input class="input" id="employeeName" name="name" value="${escapeHtml(employee?.name || "")}" required></div>
      <div class="field"><label for="employeeRole">المسمى الوظيفي</label><input class="input" id="employeeRole" name="role" value="${escapeHtml(employee?.role || "موظف")}"></div>
      <div class="field"><label for="employeePhone">رقم الهاتف</label><input class="input" id="employeePhone" name="phone" type="tel" value="${escapeHtml(employee?.phone || "")}"></div>
      <div class="field"><label for="employeeEmail">البريد الإلكتروني</label><input class="input" id="employeeEmail" name="email" type="email" value="${escapeHtml(employee?.email || "")}"></div>
      <div class="field"><label for="employeeSalary">الراتب الشهري الأساسي (د.أ)</label><input class="input" id="employeeSalary" name="salary" type="number" min="0" step="0.01" value="${employee?.salary ?? ""}" placeholder="أدخل الراتب"></div>
      <div class="field"><label for="employeeHourly">أجر الساعة العادي (د.أ)</label><input class="input" id="employeeHourly" name="hourlyRate" type="number" min="0" step="0.01" value="${employee?.hourlyRate ?? ""}" placeholder="أدخل أجر الساعة"></div>
      <div class="field field-full"><label for="employeeStatusInput">الحالة</label><select class="select" id="employeeStatusInput" name="status"><option value="active" ${employee?.status !== "inactive" ? "selected" : ""}>على رأس العمل</option><option value="inactive" ${employee?.status === "inactive" ? "selected" : ""}>غير نشط</option></select></div>
      </div><div class="modal-actions"><button class="btn btn-primary" type="submit">${editing ? "حفظ التعديلات" : "إضافة الموظف"}</button><button class="btn btn-secondary" type="button" data-action="close-modal">إلغاء</button></div></form>`;
    openModal(editing ? "تعديل بيانات الموظف" : "إضافة موظف جديد", body);
    document.getElementById("employeeForm").addEventListener("submit", event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget).entries());
      const duplicate = state.employees.some(item => item.name.trim() === data.name.trim() && item.id !== employee?.id);
      if (duplicate) return toast("يوجد موظف مسجل بهذا الاسم بالفعل.", true);
      const values = { name: data.name.trim(), role: data.role.trim(), phone: data.phone.trim(), email: data.email.trim(), salary: data.salary === "" ? null : Number(data.salary), hourlyRate: data.hourlyRate === "" ? null : Number(data.hourlyRate), status: data.status };
      if (employee) Object.assign(employee, values, { initials: initials(values.name) });
      else state.employees.push({ ...values, id: crypto.randomUUID(), initials: initials(values.name) });
      if (!saveState()) return;
      document.querySelector(".modal-backdrop")?.remove(); render(); toast(employee ? "تم تحديث ملف الموظف." : "تمت إضافة الموظف.");
    });
  }

  function leaveForm() {
    if (!state.employees.some(employee => employee.status === "active")) return toast("أضف موظفًا نشطًا أولًا.", true);
    const body = `<form class="modal-form" id="leaveForm"><div class="form-grid">
      <div class="field field-full"><label for="leaveEmployee">الموظف</label><select class="select" id="leaveEmployee" name="employeeId" required>${state.employees.filter(e => e.status === "active").map(employeeOption).join("")}</select></div>
      <div class="field"><label for="leaveType">نوع الإجازة</label><select class="select" id="leaveType" name="type"><option>سنوية</option><option>مرضية</option><option>طارئة</option><option>بدون راتب</option><option>أخرى</option></select></div>
      <div class="field"><label for="leaveFrom">من تاريخ</label><input class="input" id="leaveFrom" name="from" type="date" required></div>
      <div class="field"><label for="leaveTo">إلى تاريخ</label><input class="input" id="leaveTo" name="to" type="date" required></div>
      <div class="field field-full"><label for="leaveNote">ملاحظة</label><textarea class="textarea" id="leaveNote" name="note" rows="2"></textarea></div>
      </div><div class="modal-actions"><button class="btn btn-primary" type="submit">تسجيل الطلب</button><button class="btn btn-secondary" type="button" data-action="close-modal">إلغاء</button></div></form>`;
    openModal("طلب إجازة جديد", body);
    document.getElementById("leaveForm").addEventListener("submit", event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget).entries());
      if (data.to < data.from) return toast("تاريخ النهاية يجب أن يكون بعد تاريخ البداية.", true);
      state.leaves.push({ ...data, id: crypto.randomUUID(), status: "pending", createdAt: new Date().toISOString() });
      if (!saveState()) return;
      document.querySelector(".modal-backdrop")?.remove(); render(); toast("تم تسجيل طلب الإجازة.");
    });
  }

  function editAttendanceForm(record) {
    const body = `<form class="modal-form" id="editAttendanceForm"><div class="form-grid">
      <div class="field field-full"><label for="editAttendanceEmployee">الموظف</label><select class="select" id="editAttendanceEmployee" name="employeeId" required>${state.employees.map(employee => `<option value="${escapeHtml(employee.id)}" ${employee.id === record.employeeId ? "selected" : ""}>${escapeHtml(employee.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="editAttendanceDate">التاريخ</label><input class="input" type="date" id="editAttendanceDate" name="date" value="${escapeHtml(record.date)}" required></div>
      <div class="field"><label for="editCheckIn">وقت الحضور</label><input class="input" type="time" id="editCheckIn" name="checkIn" value="${escapeHtml(record.checkIn || "")}"></div>
      <div class="field"><label for="editCheckOut">وقت الانصراف</label><input class="input" type="time" id="editCheckOut" name="checkOut" value="${escapeHtml(record.checkOut || "")}"></div>
      <div class="field field-full"><label for="editAttendanceNote">ملاحظة</label><input class="input" id="editAttendanceNote" name="note" value="${escapeHtml(record.note || "")}"></div>
      </div><div class="modal-actions"><button class="btn btn-primary" type="submit">حفظ سجل الدوام</button><button class="btn btn-secondary" type="button" data-action="close-modal">إلغاء</button></div></form>`;
    openModal("تعديل سجل الحضور", body);
    document.getElementById("editAttendanceForm").addEventListener("submit", event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget).entries());
      if (data.checkOut && !data.checkIn) return toast("أدخل وقت الحضور قبل تسجيل الانصراف.", true);
      if (data.checkIn && data.checkOut && data.checkOut <= data.checkIn) return toast("وقت الانصراف يجب أن يكون بعد الحضور.", true);
      const duplicate = state.attendance.some(item => item.id !== record.id && item.date === data.date && item.employeeId === data.employeeId);
      if (duplicate) return toast("يوجد سجل حضور لهذا الموظف في التاريخ المحدد.", true);
      Object.assign(record, data);
      record.overtimeHours = overtimeHours(record);
      if (!saveState()) return;
      document.querySelector(".modal-backdrop")?.remove(); render(); toast("تم تحديث سجل الحضور.");
    });
  }

  function payrollForm(month) {
    const payroll = state.payroll.filter(pay => pay.month === month);
    if (!payroll.length) return toast("أنشئ مسير الشهر أولًا.", true);
    const body = `<form class="modal-form" id="payrollEditForm"><div class="form-grid">
      <div class="field field-full"><label for="payrollEmployeeSelect">الموظف</label><select class="select" id="payrollEmployeeSelect" name="payrollId">${payroll.map(pay => `<option value="${escapeHtml(pay.id)}">${escapeHtml(employeeById(pay.employeeId)?.name || "موظف")}</option>`).join("")}</select></div>
      <div class="field"><label for="incomeTax">ضريبة الدخل (يدويًا، د.أ)</label><input class="input" id="incomeTax" name="incomeTax" type="number" step="0.01" min="0" value="0" required></div>
      <div class="field"><label for="otherDeductions">اقتطاعات أخرى (يدويًا، د.أ)</label><input class="input" id="otherDeductions" name="otherDeductions" type="number" step="0.01" min="0" value="0" required></div>
      <div class="field field-full"><label for="payrollNote">ملاحظة داخلية</label><input class="input" id="payrollNote" name="note" placeholder="اختياري"></div>
      <div class="form-note field-full">تُخصم هذه المبالغ يدويًا من صافي الراتب. لا تُطبق أي قواعد ضريبية آلية.</div>
      </div><div class="modal-actions"><button class="btn btn-primary" type="submit">حفظ الاقتطاعات</button><button class="btn btn-secondary" type="button" data-action="close-modal">إلغاء</button></div></form>`;
    openModal("تعديل الاقتطاعات اليدوية", body);
    const select = document.getElementById("payrollEmployeeSelect");
    function fillDeductions() {
      const pay = state.payroll.find(item => item.id === select.value);
      document.getElementById("incomeTax").value = pay?.incomeTax || 0;
      document.getElementById("otherDeductions").value = pay?.otherDeductions || 0;
      document.getElementById("payrollNote").value = pay?.note || "";
    }
    select.addEventListener("change", fillDeductions); fillDeductions();
    document.getElementById("payrollEditForm").addEventListener("submit", event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget).entries());
      const pay = state.payroll.find(item => item.id === data.payrollId);
      pay.incomeTax = Number(data.incomeTax); pay.otherDeductions = Number(data.otherDeductions); pay.note = data.note.trim();
      calculatePayroll(pay);
      if (!saveState()) return;
      document.querySelector(".modal-backdrop")?.remove(); render(); toast("تم تحديث صافي الراتب.");
    });
  }

  function calculatePayroll(pay) {
    const settings = state.settings;
    pay.employeeInsurance = roundMoney(pay.baseSalary * Number(pay.employeeInsuranceRate ?? settings.employeeInsuranceRate) / 100);
    pay.employerInsurance = roundMoney(pay.baseSalary * Number(pay.employerInsuranceRate ?? settings.employerInsuranceRate) / 100);
    const overtimePay = settings.overtimeEnabled ? pay.overtimePay : 0;
    pay.netPay = roundMoney(pay.baseSalary + overtimePay - pay.employeeInsurance - pay.incomeTax - pay.otherDeductions);
  }

  function applyOvertimeSetting(previousEnabled, nextEnabled) {
    if (previousEnabled === nextEnabled) return;
    if (!nextEnabled) {
      state.attendance.forEach(record => {
        if (!Object.prototype.hasOwnProperty.call(record, "overtimeHours")) {
          record.overtimeHours = calculateOvertime(record);
        }
      });
      state.payroll.forEach(pay => {
        if (!pay.overtimeDisabledSnapshot) {
          pay.overtimeDisabledSnapshot = {
            overtimeHours: pay.overtimeHours,
            overtimePay: pay.overtimePay
          };
        }
        pay.overtimeHours = 0;
        pay.overtimePay = 0;
        calculatePayroll(pay);
      });
      return;
    }

    state.attendance.forEach(record => {
      record.overtimeHours = calculateOvertime(record);
    });
    state.payroll.forEach(pay => {
      const employee = employeeById(pay.employeeId);
      const records = state.attendance.filter(record => record.employeeId === pay.employeeId && monthKey(record.date) === pay.month);
      const extraHours = roundMoney(records.reduce((sum, record) => sum + overtimeHours(record), 0));
      pay.overtimeHours = extraHours;
      pay.overtimePay = roundMoney(extraHours * Number(employee?.hourlyRate || 0) * Number(state.settings.overtimeMultiplier));
      delete pay.overtimeDisabledSnapshot;
      calculatePayroll(pay);
    });
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function generatePayroll(month) {
    if (!/^\d{4}-\d{2}$/.test(month)) return toast("اختر شهرًا صالحًا لإنشاء المسير.", true);
    const employees = state.employees.filter(employee => employee.status === "active");
    if (!employees.length) return toast("لا يوجد موظفون نشطون لإنشاء المسير.", true);
    const missingSalary = employees.find(employee => employee.salary == null);
    if (missingSalary) return toast(`أدخل الراتب الأساسي للموظف ${missingSalary.name} قبل إنشاء المسير.`, true);
    const missingHourlyRate = state.settings.overtimeEnabled && employees.find(employee => employee.hourlyRate == null &&
      state.attendance.some(record => record.employeeId === employee.id && monthKey(record.date) === month && overtimeHours(record) > 0));
    if (missingHourlyRate) return toast(`أدخل أجر الساعة للموظف ${missingHourlyRate.name} لاحتساب الإضافي.`, true);
    let created = 0;
    employees.forEach(employee => {
      if (state.payroll.some(pay => pay.month === month && pay.employeeId === employee.id)) return;
      const records = state.attendance.filter(record => record.employeeId === employee.id && monthKey(record.date) === month);
      const extraHours = roundMoney(records.reduce((sum, record) => sum + overtimeHours(record), 0));
      const extraPay = roundMoney(extraHours * Number(employee.hourlyRate || 0) * Number(state.settings.overtimeMultiplier));
      const pay = {
        id: crypto.randomUUID(), employeeId: employee.id, month,
        baseSalary: Number(employee.salary) || 0, overtimeHours: extraHours, overtimePay: extraPay,
        employeeInsuranceRate: Number(state.settings.employeeInsuranceRate),
        employerInsuranceRate: Number(state.settings.employerInsuranceRate),
        employeeInsurance: 0, employerInsurance: 0, incomeTax: 0, otherDeductions: 0,
        note: "", status: "pending", createdAt: new Date().toISOString()
      };
      calculatePayroll(pay); state.payroll.push(pay); created += 1;
    });
    payrollMonthView = month;
    if (!saveState()) return;
    render(); toast(created ? `تم إنشاء ${created} سجل راتب. أدخل الضريبة والاقتطاعات يدويًا.` : "المسير موجود مسبقًا لجميع الموظفين لهذا الشهر.");
  }

  function updateSchedule(formData) {
    const schedule = {};
    for (let day = 0; day <= 6; day += 1) {
      const start = String(formData.get(`start-${day}`) || "");
      const end = String(formData.get(`end-${day}`) || "");
      if (Boolean(start) !== Boolean(end)) return { error: `أكمل وقت البداية والنهاية ليوم ${DAY_NAMES[day]} أو اتركهما فارغين.` };
      if (start && end <= start) return { error: `وقت نهاية الدوام يجب أن يكون بعد بدايته ليوم ${DAY_NAMES[day]}.` };
      schedule[day] = start && end ? { start, end } : null;
    }
    if (!Object.values(schedule).some(Boolean)) return { error: "يجب تحديد يوم عمل واحد على الأقل." };
    return { schedule };
  }

  function exportCsv(filename, rows) {
    const csv = "\uFEFF" + rows.map(row => row.map(value => {
      const text = String(value ?? "");
      const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    }).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    downloadBlob(filename, blob);
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = filename; link.click();
    URL.revokeObjectURL(url);
  }

  function exportAttendance() {
    exportCsv("attendance.csv", [["الموظف", "التاريخ", "الحضور", "الانصراف", "الساعات الإضافية", "ملاحظة"],
      ...state.attendance.map(record => [employeeById(record.employeeId)?.name || "", record.date, record.checkIn, record.checkOut, overtimeHours(record), record.note])]);
  }

  function exportPayroll() {
    exportCsv("payroll.csv", [["الموظف", "الشهر", "الراتب الأساسي", "ساعات إضافية", "بدل إضافي", "ضمان الموظف", "ضمان الشركة", "ضريبة الدخل", "اقتطاعات أخرى", "صافي الراتب", "الحالة"],
      ...state.payroll.map(pay => [employeeById(pay.employeeId)?.name || "", pay.month, pay.baseSalary, pay.overtimeHours, pay.overtimePay, pay.employeeInsurance, pay.employerInsurance, pay.incomeTax, pay.otherDeductions, pay.netPay, pay.status])]);
  }

  function exportReport() {
    const month = reportMonthView || currentMonth();
    exportCsv("hr-report.csv", [["المؤشر", "القيمة"], ["الشهر", month], ["الموظفون النشطون", state.employees.filter(e => e.status === "active").length],
      ["سجلات الحضور", state.attendance.filter(item => monthKey(item.date) === month).length],
      ["ساعات إضافية", state.attendance.filter(item => monthKey(item.date) === month).reduce((sum, item) => sum + overtimeHours(item), 0)],
      ["الإجازات المعلقة", state.leaves.filter(item => item.status === "pending" && item.from <= monthEnd(month) && item.to >= `${month}-01`).length],
      ["صافي الرواتب", state.payroll.filter(item => item.month === month).reduce((sum, item) => sum + item.netPay, 0)]]);
  }

  function exportBackup() {
    downloadBlob("alfiyya-hr-backup.json", new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" }));
    toast("تم تصدير النسخة الاحتياطية.");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.employees) || !Array.isArray(data.attendance) || !Array.isArray(data.leaves) || !Array.isArray(data.payroll) || !data.settings || typeof data.settings !== "object" || Array.isArray(data.settings)) {
          throw new Error("صيغة النسخة الاحتياطية غير مكتملة.");
        }
        normalizeOvertimeState(data);
        if (!saveState(data)) return;
        state = data;
        render(); toast("تمت استعادة البيانات بنجاح.");
      } catch (error) {
        console.error("تعذر استعادة النسخة الاحتياطية", error);
        toast(error.message || "تعذر قراءة ملف النسخة الاحتياطية.", true);
      }
    };
    reader.onerror = () => toast("تعذرت قراءة الملف.", true);
    reader.readAsText(file);
  }

  document.addEventListener("click", event => {
    const nav = event.target.closest("[data-page]");
    if (nav) {
      event.preventDefault(); currentPage = nav.dataset.page; render();
      document.getElementById("sidebar").classList.remove("open"); return;
    }
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "close-modal") document.querySelector(".modal-backdrop")?.remove();
    else if (action === "add-employee") employeeForm();
    else if (action === "edit-employee") { const employee = employeeById(id); if (employee) employeeForm(employee); }
    else if (action === "delete-employee") {
      const employee = employeeById(id);
      if (employee && window.confirm(`هل تريد حذف ملف ${employee.name}؟ ستبقى سجلاته التاريخية محفوظة.`)) {
        state.employees = state.employees.filter(item => item.id !== id);
        if (!saveState()) return;
        render(); toast("تم حذف ملف الموظف.");
      }
    } else if (action === "go-attendance") { currentPage = "attendance"; render(); }
    else if (action === "edit-attendance") { const record = state.attendance.find(item => item.id === id); if (record) editAttendanceForm(record); }
    else if (action === "add-leave") leaveForm();
    else if (action === "approve-leave" || action === "reject-leave") {
      const leave = state.leaves.find(item => item.id === id);
      if (leave) {
        leave.status = action === "approve-leave" ? "approved" : "rejected";
        if (!saveState()) return;
        render(); toast(action === "approve-leave" ? "تمت الموافقة على الإجازة." : "تم رفض طلب الإجازة.");
      }
    } else if (action === "delete-leave") {
      if (window.confirm("هل تريد حذف طلب الإجازة؟")) {
        state.leaves = state.leaves.filter(item => item.id !== id);
        if (!saveState()) return;
        render(); toast("تم حذف الطلب.");
      }
    } else if (action === "delete-attendance") {
      if (window.confirm("هل تريد حذف سجل الحضور؟")) {
        state.attendance = state.attendance.filter(item => item.id !== id);
        if (!saveState()) return;
        render(); toast("تم حذف سجل الحضور.");
      }
    } else if (action === "edit-payroll") payrollForm(state.payroll.find(pay => pay.id === id)?.month);
    else if (action === "mark-paid") {
      const pay = state.payroll.find(item => item.id === id);
      if (pay) {
        pay.status = "paid"; pay.paidAt = new Date().toISOString();
        if (!saveState()) return;
        render(); toast("تم تأكيد دفع الراتب.");
      }
    } else if (action === "delete-payroll") {
      if (window.confirm("هل تريد حذف سجل الراتب؟")) {
        state.payroll = state.payroll.filter(item => item.id !== id);
        if (!saveState()) return;
        render(); toast("تم حذف سجل الراتب.");
      }
    } else if (action === "export-attendance") exportAttendance();
    else if (action === "export-payroll") exportPayroll();
    else if (action === "export-report") exportReport();
    else if (action === "backup-export") exportBackup();
    else if (action === "backup-import") document.getElementById("backupFile").click();
  });

  document.getElementById("logoutButton").addEventListener("click", () => {
    try { sessionStorage.removeItem(SESSION_KEY); }
    catch (error) { console.error("تعذر إنهاء جلسة المدير", error); }
    showAuth();
  });

  document.addEventListener("submit", async event => {
    if (event.target.id === "attendanceForm") {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target).entries());
      if (data.checkOut && !data.checkIn) return toast("أدخل وقت الحضور قبل تسجيل الانصراف.", true);
      if (data.checkIn && data.checkOut && data.checkOut <= data.checkIn) return toast("وقت الانصراف يجب أن يكون بعد الحضور.", true);
      const duplicate = state.attendance.some(record => record.date === data.date && record.employeeId === data.employeeId);
      if (duplicate) return toast("يوجد سجل حضور لهذا الموظف في التاريخ المحدد.", true);
      const record = { ...data, id: crypto.randomUUID() };
      record.overtimeHours = overtimeHours(record);
      state.attendance.push(record);
      if (!saveState()) return;
      render(); toast("تم تسجيل الحضور والانصراف.");
    } else if (event.target.id === "payrollForm") {
      event.preventDefault(); generatePayroll(new FormData(event.target).get("month"));
    } else if (event.target.id === "settingsForm") {
      event.preventDefault();
      const data = new FormData(event.target);
      const result = updateSchedule(data);
      if (result.error) return toast(result.error, true);
      const previousOvertimeEnabled = state.settings.overtimeEnabled !== false;
      const nextOvertimeEnabled = data.has("overtimeEnabled");
      state.settings = {
        ...state.settings,
        company: String(data.get("company")).trim(), city: String(data.get("city")).trim(),
        currency: String(data.get("currency")).trim(),
        overtimeEnabled: nextOvertimeEnabled,
        overtimeMultiplier: Number(data.get("overtimeMultiplier")),
        employeeInsuranceRate: Number(data.get("employeeInsuranceRate")),
        employerInsuranceRate: Number(data.get("employerInsuranceRate")),
        schedule: result.schedule
      };
      applyOvertimeSetting(previousOvertimeEnabled, nextOvertimeEnabled);
      if (!saveState()) return;
      render(); toast("تم حفظ إعدادات الشركة.");
    } else if (event.target.id === "managerPasswordForm") {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target).entries());
      try {
        const stored = JSON.parse(localStorage.getItem(AUTH_KEY));
        const saltBytes = Uint8Array.from(atob(stored.salt), character => character.charCodeAt(0));
        if (await passwordDigest(data.currentPassword, saltBytes) !== stored.digest) return toast("كلمة المرور الحالية غير صحيحة.", true);
        if (data.newPassword !== data.confirmPassword) return toast("كلمتا المرور الجديدتان غير متطابقتين.", true);
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const digest = await passwordDigest(data.newPassword, salt);
        localStorage.setItem(AUTH_KEY, JSON.stringify({ salt: encodeBase64(salt), digest, iterations: AUTH_ITERATIONS }));
        event.target.reset(); toast("تم تحديث كلمة مرور المدير.");
      } catch (error) {
        console.error("تعذر تحديث كلمة مرور المدير", error);
        toast("تعذر تحديث كلمة المرور. تحقق من تخزين المتصفح.", true);
      }
    }
  });

  document.addEventListener("input", event => {
    if (event.target.id === "employeeSearch" || event.target.id === "employeeStatus") filterEmployees();
  });

  document.addEventListener("change", event => {
    if (event.target.id === "payrollMonthFilter") { payrollMonthView = event.target.value; render(); }
    if (event.target.id === "reportMonthFilter") { reportMonthView = event.target.value; render(); }
    if (event.target.id === "backupFile") importBackup(event.target.files?.[0]);
    if (event.target.matches('input[name^="workday-"]')) {
      const row = event.target.closest(".workday-row");
      row.querySelectorAll('input[type="time"]').forEach(input => {
        input.disabled = !event.target.checked;
        if (input.disabled) input.value = "";
      });
    }
  });

  function filterEmployees() {
    const search = (document.getElementById("employeeSearch")?.value || "").trim().toLocaleLowerCase("ar");
    const status = document.getElementById("employeeStatus")?.value || "";
    const employees = state.employees.filter(employee => employee.name.toLocaleLowerCase("ar").includes(search) && (!status || employee.status === status));
    const rows = document.getElementById("employeeRows");
    if (rows) rows.innerHTML = employeeTableRows(employees);
  }

  document.getElementById("menuToggle").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat("ar-JO", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  render();
  let hasSession = false;
  try { hasSession = sessionStorage.getItem(SESSION_KEY) === "1" && Boolean(localStorage.getItem(AUTH_KEY)); }
  catch (error) { console.error("تعذر قراءة جلسة المدير", error); }
  if (hasSession) document.getElementById("authScreen").hidden = true;
  else showAuth();
})();
