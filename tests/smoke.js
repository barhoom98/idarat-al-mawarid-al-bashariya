// Browser smoke test: loads the app against an in-memory stand-in for Supabase (no network, generic test data),
// opens every page on a desktop and a phone screen, and fails on any JavaScript error.
// Run: node tests/smoke.js [screenshots-folder]      Needs Node and Playwright with Chromium (npm i -D playwright; npx playwright install chromium).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), outDir = process.argv[2] || '';
const stub = `(() => {
  const pad = (n) => String(n).padStart(2, '0');
  const T = { app_admins: [{ email: 'alabed@users.millennium-hr.invalid' }], settings: [{ id: 'main', data: { start_date: '2026-10-01', grace: 15, ded_late: true, holidays: [{ date: '2026-10-21', name: 'عطلة تجريبية' }] } }],
    employees: [], leaves: [{ id: 'l1', data: { employee_id: 'emp-05', type: 'annual', status: 'pending', start: '2026-11-08', end: '2026-11-10', days: 3, note: '' } }],
    clients: [{ id: 'c1', data: { name: 'مؤسسة تجريبية للتجارة', kind: 'est', tax_no: '12345678', employee_id: 'emp-02', sales_tax: true, fee: 150 } }],
    tasks: [{ id: 't1', data: { title: 'إقرار ضريبة المبيعات لشهري 9–10', client_id: 'c1', employee_id: 'emp-02', category: 'إقرار ضريبة المبيعات', due: '2026-10-25', priority: 'high', status: 'progress', recur: 'bimonthly' } }],
    payroll: [], attendance_days: [
      { date: '2026-10-26', data: { rec: { 'emp-03': { mark: 'field', note: 'مهمة خارجية' } } } },
      { date: '2026-10-25', data: { rec: { 'emp-02': { in: '08:40' }, 'emp-03': { in: '08:41' } } } },
    ], punches: [], employee_departures: [{ id: 'legacy-dep', employee_id: 'emp-03', employee_name: 'موظف ثالث', departed_at: '2026-10-25T10:00:00.000Z', returned_at: '2026-10-25T10:30:00.000Z' }], departure_permissions: [], bridge: [{ id: 'main', key: 'abc123', last_seen: new Date(Date.now() - 120000).toISOString(), device: 'office' }] };
  const names = ['المدير العام','موظف أول','موظف ثانٍ','موظف ثالث','موظفة رابعة','موظفة خامسة','موظفة سادسة'];
  names.forEach((n, i) => T.employees.push({ id: 'emp-0' + (i + 1), data: { annual_days: i === 1 ? 21 : 14, leave_open_balance: i === 1 ? 27 : 0, leave_open_date: '2026-10-31', name: n, title: i ? 'محاسب' : 'المدير العام', phone: i === 6 ? '' : '+962 7 9000 000' + (i + 1), fp_id: String(i + 1), basic_salary: [1000,600,600,600,500,500,500][i], allowances: 30, ssc: true, track: i !== 6, active: true, order: i + 1, hire_date: '2022-03-01' } }));
  T.employees[5].data.active = false; T.employees[6].data.field_from = '2026-10-28'; T.employees[6].data.field_to = '2026-12-31'; T.employees[0].data.board = { amount: 1200, tax: 40 }; // inactive employee; field work; board member statement
  for (let i = 1; i <= 450; i++) T.clients.push({ id: 'cx' + i, data: { name: 'عميل ' + i + ' للاختبار', kind: i % 4 ? 'person' : 'company', tax_no: String(9000000 + i), employee_id: '', gst_cycle: '', income_tax: true } }); // an office-sized list of income-tax files
  let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let d = 1; d <= 27; d++) { const ds = '2026-10-' + pad(d); const dw = new Date(ds + 'T00:00:00Z').getUTCDay(); if (dw === 5 && d !== 23) continue;
    for (let i = 1; i <= 7; i++) { if (rnd() < 0.05) continue; const a = i === 2 ? 520 : i === 3 ? 521 : 8 * 60 + 15 + Math.floor(rnd() * 32); const end = dw === 4 ? 870 : 1050; const b = i === 3 && d === 25 ? 1095 : end + Math.floor(rnd() * 70) - 10;
      T.punches.push({ fp_id: String(i), punched_at: ds + ' ' + pad(Math.floor(a / 60)) + ':' + pad(a % 60) + ':00', source: 'device' });
      if (d < 27) T.punches.push({ fp_id: String(i), punched_at: ds + ' ' + pad(Math.floor(b / 60)) + ':' + pad(b % 60) + ':00', source: 'device' }); } }
  T.punches.push(
    { fp_id: '2', punched_at: '2026-01-05 08:40:00', source: 'device' },
    { fp_id: '2', punched_at: '2026-01-05 17:30:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-01-05 08:41:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-01-05 18:15:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-01-06 08:46:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-01-06 18:15:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-10-28 08:46:00', source: 'device' },
    { fp_id: '3', punched_at: '2026-10-28 18:15:00', source: 'device' },
    { fp_id: '5', punched_at: '2026-10-28 08:30:00', source: 'device' },
    { fp_id: '5', punched_at: '2026-10-28 17:20:00', source: 'device' },
  );
  function Q(table) { this.t = table; this.f = []; this.r = null; this.single = false; this.op = 'select'; }
  Q.prototype.select = function () { this.returning = true; return this; };
  Q.prototype.eq = function (k, v) { this.f.push((x) => (x[k] ?? (x.data && x.data[k])) === v); return this; };
  Q.prototype.gte = function (k, v) { this.f.push((x) => String(x[k]) >= v); return this; };
  Q.prototype.lte = function (k, v) { this.f.push((x) => String(x[k]) <= v); return this; };
  Q.prototype.lt = function (k, v) { this.f.push((x) => String(x[k]) < v); return this; };
  Q.prototype.is = function (k, v) { this.f.push((x) => v === null ? x[k] == null : x[k] === v); return this; };
  Q.prototype.order = function () { return this; };
  Q.prototype.range = function (a, b) { this.r = [a, b]; return this; };
  Q.prototype.maybeSingle = function () { this.single = true; return this; };
  Q.prototype.insert = function (rows) { this.op = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; };
  Q.prototype.upsert = function (rows) { this.op = 'upsert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; };
  Q.prototype.update = function (v) { this.op = 'update'; this.val = v; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.then = function (res, rej) {
    const tb = (T[this.t] = T[this.t] || []);
    let out;
    if (this.op === 'insert') {
      const inserted = [];
      for (const r of this.rows) {
        if (this.t === 'employee_departures' && tb.some((x) => x.employee_id === r.employee_id && x.returned_at == null)) return Promise.resolve({ data: null, error: { code: '23505', message: 'one open departure per employee' } }).then(res, rej);
        const row = { ...r, departed_at: r.departed_at || new Date().toISOString(), returned_at: r.returned_at || null };
        tb.push(row); inserted.push(row);
      }
      out = { data: inserted, error: null };
    }
    else if (this.op === 'upsert') { this.rows.forEach((r) => { const k = r.id ?? r.date; const i = tb.findIndex((x) => (x.id ?? x.date) === k && k != null); if (i >= 0) tb[i] = r; else tb.push(r); }); out = { data: this.rows, error: null }; }
    else if (this.op === 'update') { const rows = tb.filter((x) => this.f.every((f) => f(x))); rows.forEach((x) => Object.assign(x, this.val)); out = { data: this.returning ? rows : null, error: null }; }
    else if (this.op === 'delete') {
      if (this.t === 'departure_permissions' && window.__denyDepartureDelete) return Promise.resolve({ data: null, error: { code: '42501', message: 'row-level security violation' } }).then(res, rej);
      T[this.t] = tb.filter((x) => !this.f.every((f) => f(x))); out = { data: null, error: null };
    }
    else { let d = tb.filter((x) => this.f.every((f) => f(x))); if (this.r) d = d.slice(this.r[0], this.r[1] + 1); out = { data: this.single ? d[0] || null : d, error: null }; }
    return Promise.resolve(JSON.parse(JSON.stringify(out))).then(res, rej);
  };
  const session = { user: { id: 'u1', email: window.__oldEmail ? 'old@example.com' : 'alabed@users.millennium-hr.invalid' } }; const fresh = { user: { id: 'u1', email: 'alabed@users.millennium-hr.invalid' } };
  const client = { from: (t) => new Q(t), rpc: async (name, args) => {
    if (name !== 'create_departure_permission') return { data: null, error: { message: 'unknown rpc' } };
    if (args.p_time_to <= args.p_time_from) return { data: null, error: { code: '23514', message: 'departure_permission_invalid_range' } };
    const overlaps = T.departure_permissions.some((x) => x.employee_id === args.p_employee_id && x.permission_date === args.p_permission_date && args.p_time_from < x.time_to && args.p_time_to > x.time_from);
    if (overlaps) return { data: null, error: { code: 'P0001', message: 'departure_permission_overlap' } };
    const row = { id: args.p_id, employee_id: args.p_employee_id, employee_name: args.p_employee_name, permission_date: args.p_permission_date, time_from: args.p_time_from, time_to: args.p_time_to, created_at: new Date().toISOString() };
    T.departure_permissions.push(row); return { data: [row], error: null };
  }, functions: { invoke: async (name, o) => { (window.__inv = window.__inv || []).push([name, o && o.body]); return { data: o && o.body && o.body.mode === 'key' ? { key: 'BAAA' } : { ok: true }, error: null }; } }, channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    auth: { getSession: async () => ({ data: { session: window.__loggedOut ? null : session } }), refreshSession: async () => { window.__refreshed = true; return { data: { session: fresh }, error: null }; }, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signInWithPassword: async (c) => { window.__signedWith = c.email; return { data: { session: fresh }, error: null }; }, signOut: async () => ({}), updateUser: async () => ({ error: null }) } };

  window.__xl = { merges: [], rows: {} };
  function Cell(sh, r, c) { this.sh = sh; this.r = r; this.c = c; }
  Object.defineProperty(Cell.prototype, 'value', { get() { return (this.sh.data[this.r] || {})[this.c]; }, set(v) { (this.sh.data[this.r] = this.sh.data[this.r] || {})[this.c] = v; } });
  function Sheet(name) { this.name = name; this.data = {}; this.merges = []; this.columns = []; this.pageSetup = {}; this.headerFooter = {}; window.__xl.rows[name] = this.data; }
  Sheet.prototype.addImage = function () { window.__xl.images = (window.__xl.images || 0) + 1; };
  Sheet.prototype.mergeCells = function (a, b, c, d) { if (c < a || d < b) throw new Error('bad merge'); this.merges.push([a, b, c, d]); window.__xl.merges.push([this.name, a, b, c, d]); };
  Sheet.prototype.getCell = function (r, c) { return new Cell(this, r, c); };
  Sheet.prototype.getRow = function (r) { const sh = this; return { height: 0, getCell: (c) => new Cell(sh, r, c) }; };
  window.ExcelJS = { Workbook: function () { this.calcProperties = {}; this.sheets = []; this.addImage = () => 1; this.addWorksheet = (n) => { const s = new Sheet(n); this.sheets.push(s); return s; }; this.xlsx = { writeBuffer: async () => new ArrayBuffer(8) }; } };
  window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:x'; }; window.__dl = [];
  const oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); else oc.call(this); };
  window.__pdfSource = ''; window.html2pdf = () => { let source; const worker = { set() { return worker; }, from(el) { source = el; return worker; }, toPdf() { return worker; }, outputPdf: async () => { window.__pdfSource = source && source.textContent || ''; return new Blob(['test-pdf'], { type: 'application/pdf' }); } }; return worker; };
  window.__T = T;
  // speech stand-in: the test feeds results into the recogniser the app created
  window.SpeechRecognition = function () { window.__sr = this; };
  window.SpeechRecognition.prototype = { start() {}, stop() { if (this.onend) this.onend(); }, abort() {} };
  window.supabase = { createClient: () => client };
})();`;

(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [label, vp] of [['desktop', { width: 1360, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const p = await b.newPage({ viewport: vp });
    p.on('pageerror', (e) => errs.push(label + ' pageerror: ' + e.message));
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.host === 'app.local') { const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : undefined }) : r.fulfill({ status: 404 }); }
      if (/supabase-js/.test(u.pathname)) return r.fulfill({ body: stub, contentType: 'text/javascript' });
      if (u.pathname === '/functions/v1/task-cal') return u.searchParams.get('k') === 'tk-cal' // the employee's calendar page (cal.html), with invented data
        ? r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 'tk-cal', title: 'تقديم إقرار ضريبة المبيعات عن الفترة الأخيرة من السنة', client: 'مؤسسة تجريبية للتجارة والاستيراد والتصدير', tax_no: '12345678', due: '2026-11-24', time: '10:00', years: '2024، 2025', notes: 'إحضار كشف الحساب', priority: 'urgent', done: false, employee: 'موظف تجريبي', company: 'شركة الاختبار' }) })
        : r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":"not_found"}' });
      return r.abort(); // everything else (CDNs, fonts) is offline in the test
    });
    await p.goto('http://app.local/'); await p.waitForTimeout(1200);
    const sideways = async (where) => {
      const bad = await p.evaluate(() => {
        const out = document.documentElement.scrollWidth > innerWidth + 1 ? ['the page'] : [];
        document.querySelectorAll('#view *').forEach((el) => { if (el.clientWidth && (el.classList.contains('tbl-wrap') || (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)))) out.push(el.className || el.tagName); });
        return out;
      });
      if (bad.length) errs.push('phone ' + where + ': scrolls sideways or shows a table: ' + bad.join(', '));
    };
    for (const h of ['home', 'attendance', 'leaves', 'payroll', 'employees', 'tasks', 'clients', 'config']) {
      await p.goto('http://app.local/#' + h); await p.waitForTimeout(500);
      if (outDir) { fs.mkdirSync(outDir, { recursive: true }); await p.screenshot({ path: path.join(outDir, label + '-' + h + '.png'), fullPage: true }); }
      if (label === 'phone') await sideways(h);
    }
    // phone: icon tab bar, no table and nothing that scrolls sideways on any page or attendance tab; desktop keeps its tables
    const bar = await p.evaluate(() => ({ shown: getComputedStyle(document.getElementById('tabbar')).display !== 'none', items: document.querySelectorAll('#tabbar > *').length }));
    if (bar.shown !== (label === 'phone') || bar.items !== 5) errs.push(label + ': tab bar ' + JSON.stringify(bar));
    if (label === 'phone') {
      await p.goto('http://app.local/#attendance'); await p.waitForTimeout(300);
      for (const tab of ['month', 'import', 'day', 'departures']) { await p.evaluate((v) => document.querySelector('[data-act="att-tab"][data-v="' + v + '"]').click(), tab); await p.waitForTimeout(250); await sideways('attendance/' + tab); }
      await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="month"]').click()); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector('[data-act="att-emp"]').click()); await p.waitForTimeout(250); await sideways('attendance/month of one employee');
      await p.goto('http://app.local/#clients'); await p.waitForTimeout(400);
      const before = await p.$$eval('#view .rec', (x) => x.length);
      await p.evaluate(() => { const d = [...document.querySelectorAll('#view details.sect')].pop(); d.open = true; }); await p.waitForTimeout(400);
      const opened = await p.$$eval('#view .rec', (x) => x.length);
      await p.evaluate(() => document.querySelector('[data-act="client-more"]').click()); await p.waitForTimeout(300);
      const more = await p.$$eval('#view .rec', (x) => x.length);
      if (before > 5 || opened !== before + 60 || more !== opened + 60) errs.push('phone: income-tax group cards ' + [before, opened, more].join(' → '));
      await sideways('clients with 451 files');
      await p.evaluate(() => document.querySelector('#tabbar [data-act="more"]').click()); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector('.modal a.app-tile[href="#clients"]').click()); await p.waitForTimeout(400);
      const went = await p.evaluate(() => location.hash === '#clients' && !document.querySelector('.modal') && document.querySelector('#tabbar [data-act="more"]').getAttribute('aria-current') === 'page');
      if (!went) errs.push('phone: «المزيد» did not open the clients page');
    }
    // Same-day departure permits allow non-overlapping ranges, open a letter/PDF, preserve legacy movement rows, and do not touch attendance or payroll.
    await p.goto('http://app.local/#attendance'); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="departures"]').click());
    await p.waitForSelector('[data-act="departure-permission-new"]');
    const beforeDepartures = await p.evaluate(() => JSON.stringify({ days: window.__T.attendance_days, punches: window.__T.punches, payroll: window.__T.payroll, legacy: window.__T.employee_departures }));
    const createPermission = async (from, to) => {
      await p.click('[data-act="departure-permission-new"]');
      await p.waitForSelector('#mform select[name="employee_id"]');
      await p.selectOption('#mform select[name="employee_id"]', 'emp-02');
      await p.$eval('#mform input[name="time_from"]', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, from);
      await p.$eval('#mform input[name="time_to"]', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, to);
      const date = await p.$eval('#mform input[name="permission_date"]', (el) => el.value);
      const duration = await p.$eval('#departure-permission-duration', (el) => el.textContent);
      await p.click('#msubmit');
      return { date, duration };
    };
    const firstPermissionForm = await createPermission('09:15', '11:20');
    const permissionDate = firstPermissionForm.date;
    if (firstPermissionForm.duration !== 'ساعتان و5 دقائق')
      errs.push(label + ': form duration calculation ' + JSON.stringify(firstPermissionForm));
    await p.waitForSelector('.doc-wrap .lvdoc');
    const firstPermissionDoc = await p.evaluate(() => {
      const doc = document.querySelector('.doc-wrap .lvdoc'), sheet = doc && doc.querySelector('.sheet');
      return { text: doc && doc.textContent || '', sheets: doc && doc.querySelectorAll('.sheet').length || 0, pdf: !!document.querySelector('[data-act="doc-pdf"]'), print: !!document.querySelector('[data-act="doc-print"]'), sheetText: sheet && sheet.textContent || '' };
    });
    const expectedPdf = 'إذن-مغادرة-موظف-أول-' + permissionDate + '.pdf';
    if (label === 'phone') await sideways('departure permission preview');
    await p.click('[data-act="doc-pdf"]');
    await p.waitForFunction((name) => window.__dl.includes(name), expectedPdf, { timeout: 5000 });
    const firstPermission = await p.evaluate(() => ({
      rows: window.__T.departure_permissions.length,
      row: window.__T.departure_permissions[0],
      pdfSource: window.__pdfSource,
      pdfBlob: window.__blobs[window.__blobs.length - 1] && window.__blobs[window.__blobs.length - 1].type,
      downloads: window.__dl.slice(),
      snapshot: JSON.stringify({ days: window.__T.attendance_days, punches: window.__T.punches, payroll: window.__T.payroll, legacy: window.__T.employee_departures }),
    }));
    if (firstPermission.rows !== 1 || firstPermission.row.employee_id !== 'emp-02' || firstPermission.row.time_from !== '09:15' || firstPermission.row.time_to !== '11:20' ||
      !firstPermissionDoc.text.includes('9:15 ص') || !firstPermissionDoc.text.includes('11:20 ص') || !firstPermissionDoc.text.includes(permissionDate.split('-').reverse().join('/')) ||
      !firstPermissionDoc.text.includes('ساعتان و5 دقائق') || firstPermissionDoc.sheets !== 1 || !firstPermissionDoc.pdf || !firstPermissionDoc.print ||
      !firstPermission.pdfSource.includes('11:20 ص') || !firstPermission.pdfSource.includes('ساعتان و5 دقائق') ||
      firstPermission.pdfBlob !== 'application/pdf' || !firstPermission.downloads.includes(expectedPdf) || firstPermission.snapshot !== beforeDepartures)
      errs.push(label + ': permission form/document/PDF/isolation ' + JSON.stringify({ firstPermission, firstPermissionDoc, expectedPdf }));
    await p.click('[data-act="modal-close"]');
    await createPermission('11:20', '12:00'); // adjacent ranges are allowed
    await p.waitForFunction(() => window.__T.departure_permissions.length === 2 && !!document.querySelector('.doc-wrap .lvdoc'));
    await p.click('[data-act="modal-close"]');
    await createPermission('13:00', '13:00'); // the end must be later than the start
    await p.waitForFunction(() => !document.getElementById('merr').hidden);
    const invalidRange = await p.evaluate(() => ({ count: window.__T.departure_permissions.length, error: document.getElementById('merr').textContent }));
    if (invalidRange.count !== 2 || !invalidRange.error.includes('بعد')) errs.push(label + ': invalid time range was not rejected ' + JSON.stringify(invalidRange));
    await p.click('[data-act="modal-close"]');
    await createPermission('10:00', '11:30'); // overlaps the first range
    await p.waitForFunction(() => !document.getElementById('merr').hidden);
    const overlap = await p.evaluate(() => ({ count: window.__T.departure_permissions.length, error: document.getElementById('merr').textContent }));
    if (overlap.count !== 2 || !overlap.error.includes('تتداخل'))
      errs.push(label + ': overlapping permission was not rejected ' + JSON.stringify(overlap));
    await p.click('[data-act="modal-close"]');
    const wrongPermissionId = firstPermission.row.id;
    const deleteSelector = (id) => '[data-act="departure-permission-delete"][data-id="' + id + '"]';
    await p.click(deleteSelector(wrongPermissionId));
    await p.waitForSelector('.modal[aria-label="حذف إذن المغادرة"]');
    if (await p.evaluate(() => window.__T.departure_permissions.length) !== 2) errs.push(label + ': opening delete confirmation removed a permission');
    await p.click('[data-act="modal-close"]');
    await p.click(deleteSelector(wrongPermissionId));
    await p.waitForSelector('.modal[aria-label="حذف إذن المغادرة"]');
    await p.click('#msubmit');
    await p.waitForFunction((id) => window.__T.departure_permissions.length === 1 && !window.__T.departure_permissions.some((x) => x.id === id), wrongPermissionId);
    await p.evaluate(() => { window.__denyDepartureDelete = true; });
    const remainingId = await p.evaluate(() => window.__T.departure_permissions[0].id);
    await p.click(deleteSelector(remainingId));
    await p.waitForSelector('.modal[aria-label="حذف إذن المغادرة"]');
    await p.click('#msubmit');
    await p.waitForFunction(() => !document.getElementById('merr').hidden);
    const deniedDelete = await p.evaluate(() => ({ count: window.__T.departure_permissions.length, error: document.getElementById('merr').textContent }));
    if (deniedDelete.count !== 1 || !deniedDelete.error.includes('صلاحية'))
      errs.push(label + ': RLS-denied delete changed the permission ' + JSON.stringify(deniedDelete));
    await p.evaluate(() => { window.__denyDepartureDelete = false; });
    await p.click('[data-act="modal-close"]');
    const correctedPermission = await createPermission('10:00', '11:20');
    if (correctedPermission.duration !== 'ساعة واحدة و20 دقيقة') errs.push(label + ': corrected permission duration ' + JSON.stringify(correctedPermission));
    await p.waitForFunction(() => window.__T.departure_permissions.length === 2 && !!document.querySelector('.doc-wrap .lvdoc'));
    await p.click('[data-act="modal-close"]');
    await p.click('[data-act="departure-permission-print"]');
    await p.waitForSelector('.doc-wrap .lvdoc');
    const historyDoc = await p.$eval('.doc-wrap .lvdoc', (el) => el.textContent);
    if (!historyDoc.includes('إذن مغادرة') || !historyDoc.includes('10:00 ص')) errs.push(label + ': saved permission cannot be reopened from today history');
    if (label === 'phone') await sideways('departure permission history document');
    await p.click('[data-act="modal-close"]');
    const permissionResult = await p.evaluate((before) => ({
      count: window.__T.departure_permissions.length,
      history: document.querySelector('#view').textContent.includes('أذونات اليوم'),
      ranges: document.querySelector('#view').textContent.includes('10:00 ص') && document.querySelector('#view').textContent.includes('12:00 م'),
      duration: document.querySelector('#view').textContent.includes('ساعة واحدة و20 دقيقة'),
      snapshot: JSON.stringify({ days: window.__T.attendance_days, punches: window.__T.punches, payroll: window.__T.payroll, legacy: window.__T.employee_departures }),
      before,
    }), beforeDepartures);
    if (permissionResult.count !== 2 || !permissionResult.history || !permissionResult.ranges || !permissionResult.duration || permissionResult.snapshot !== permissionResult.before)
      errs.push(label + ': permission history/isolation ' + JSON.stringify(permissionResult));
    // emergency leave uses the existing leave record, opens its print/PDF preview, and cannot be duplicated or recorded on a day off
    const openAttendanceDay = async (date) => {
      await p.goto('http://app.local/#attendance'); await p.waitForSelector('[data-act="att-tab"][data-v="day"]');
      await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="day"]').click());
      await p.waitForSelector('#att-date');
      await p.evaluate((d) => { const el = document.getElementById('att-date'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, date);
      await p.waitForTimeout(180);
      await p.evaluate(() => { const el = document.querySelector('[data-act="att-edit"][data-emp="emp-02"]'); if (!el) throw new Error('employee attendance editor missing'); el.click(); });
      await p.waitForTimeout(180);
    };
    await openAttendanceDay('2026-10-09'); // Friday
    const typeOptions = await p.$eval('#mform select[name="mark"]', (el) => Array.from(el.options, (o) => o.value));
    if (!typeOptions.includes('field') || !typeOptions.includes('emergency')) errs.push(label + ': day type options ' + JSON.stringify(typeOptions));
    await p.selectOption('#mform select[name="mark"]', 'emergency');
    await p.click('#msubmit'); await p.waitForTimeout(120);
    const blockedHoliday = await p.$eval('#merr', (el) => !el.hidden && el.textContent.includes('عطلة'));
    const holidayLeaveCount = await p.evaluate(() => window.__T.leaves.filter((l) => l.data.employee_id === 'emp-02' && l.data.type === 'emergency' && l.data.start === '2026-10-09').length);
    if (!blockedHoliday || holidayLeaveCount) errs.push(label + ': emergency leave was not blocked on a non-working day');
    await p.click('[data-act="modal-close"]');
    await openAttendanceDay('2026-10-04');
    await p.selectOption('#mform select[name="mark"]', 'emergency');
    const punchCountBeforeLeave = await p.evaluate(() => window.__T.punches.length);
    await p.click('#msubmit'); await p.waitForTimeout(450);
    const emergencyDoc = await p.evaluate(() => {
      const doc = document.querySelector('.doc-wrap .lvdoc');
      const leave = window.__T.leaves.find((l) => l.data.employee_id === 'emp-02' && l.data.type === 'emergency' && l.data.start === '2026-10-04');
      return { saved: !!leave && leave.data.status === 'approved' && leave.data.days === 1, title: !!doc && doc.textContent.includes('تم اعتماد إجازة طارئة'), annualBalanceHidden: !!doc && !doc.textContent.includes('رصيد الإجازات'), pdf: !!document.querySelector('[data-act="doc-pdf"]'), punches: window.__T.punches.length };
    });
    if (!emergencyDoc.saved || !emergencyDoc.title || !emergencyDoc.annualBalanceHidden || !emergencyDoc.pdf || emergencyDoc.punches !== punchCountBeforeLeave) errs.push(label + ': emergency leave workflow ' + JSON.stringify(emergencyDoc));
    await p.click('[data-act="modal-close"]');
    await openAttendanceDay('2026-10-04');
    await p.click('#msubmit'); await p.waitForTimeout(450);
    const duplicateCount = await p.evaluate(() => window.__T.leaves.filter((l) => l.data.employee_id === 'emp-02' && l.data.type === 'emergency' && l.data.start === '2026-10-04').length);
    if (duplicateCount !== 1) errs.push(label + ': repeated emergency leave selection created ' + duplicateCount + ' records');
    await p.click('[data-act="modal-close"]');
    // annual attendance: active tracked employees only, a 10-minute grace, monthly drill-down and overtime totals
    await p.goto('http://app.local/#attendance'); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="year"]').click());
    await p.waitForTimeout(200);
    await p.evaluate(() => { const y = document.getElementById('att-year'); y.value = '2026'; y.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => document.querySelector('[data-act="att-year-emp"][data-v="emp-02"]'), null, { timeout: 5000 });
    if (label === 'desktop') {
      const annual = await p.evaluate(() => {
        const row = (id) => document.querySelector('tr[data-act="att-year-emp"][data-v="' + id + '"]');
        return { e2: row('emp-02') && [...row('emp-02').cells].map((c) => c.textContent.trim()), e3: row('emp-03') && [...row('emp-03').cells].map((c) => c.textContent.trim()), hidden: !document.querySelector('[data-act="att-year-emp"][data-v="emp-06"]') && !document.querySelector('[data-act="att-year-emp"][data-v="emp-07"]') };
      });
      if (!annual.e2 || annual.e2[5] !== '0' || !annual.e3 || Number(annual.e3[5]) <= 0 || !annual.e3[8] || !annual.hidden || !(await p.textContent('#view')).includes('أقدم سجل حضور محفوظ لهذه السنة هو'))
        errs.push('desktop: annual summary grace / overtime / employee scope ' + JSON.stringify(annual));
      await p.evaluate(() => document.querySelector('tr[data-act="att-year-emp"][data-v="emp-03"]').click()); await p.waitForTimeout(250);
      if (!(await p.textContent('#view')).includes('التفصيل الشهري') || !(await p.textContent('#view')).includes('دقائق التأخير'))
        errs.push('desktop: annual employee monthly breakdown is missing lateness details');
      const jan = await p.evaluate(() => { const r = document.querySelector('tr[data-month="2026-01"]'); return r && [...r.cells].map((c) => c.textContent.trim()); });
      if (!jan || jan[1] !== '23' || jan[5] !== '2' || jan[6] !== '0:07' || jan[7] !== '1:30')
        errs.push('desktop: January 2026 fingerprint lateness / overtime totals ' + JSON.stringify(jan));
      await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="month"]').click());
      await p.evaluate(() => { const m = document.getElementById('att-month'); m.value = '2026-10'; m.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
      const monthLate = await p.$eval('tr[data-act="att-emp"][data-v="emp-03"]', (row) => row.cells[5].textContent.trim());
      if (monthLate !== '1') errs.push('desktop: monthly attendance no longer uses its existing 15-minute grace (' + monthLate + ')');
    } else {
      const annual = await p.evaluate(() => {
        const card = (id) => document.querySelector('details[data-k="ay:' + id + '"]');
        return { e2: card('emp-02') && card('emp-02').querySelector('summary').textContent, e3: card('emp-03') && card('emp-03').querySelector('summary').textContent, hidden: !card('emp-06') && !card('emp-07') };
      });
      if (!annual.e2 || !annual.e2.includes('تأخير 0 مرة') || !annual.e3 || !/تأخير [1-9]\d* مرة/.test(annual.e3) || !annual.hidden)
        errs.push('phone: annual summary grace / employee scope ' + JSON.stringify(annual));
      await p.evaluate(() => { const c = document.querySelector('details[data-k="ay:emp-03"]'); c.open = true; c.querySelector('[data-act="att-year-emp"]').click(); }); await p.waitForTimeout(250);
      if (!(await p.textContent('#view')).includes('التفصيل الشهري') || !(await p.textContent('#view')).includes('إضافي عادي'))
        errs.push('phone: annual employee monthly breakdown is missing overtime details');
      const jan = await p.evaluate(() => { const r = document.querySelector('details[data-k="aym:2026-01"]'); return r && r.querySelector('summary').textContent; });
      if (!jan || !jan.includes('حضور 2 من 23 يوم') || !jan.includes('تأخير 2 مرة') || !jan.includes('إضافي 1:30'))
        errs.push('phone: January 2026 fingerprint lateness / overtime totals ' + JSON.stringify(jan));
    }
    // daily, monthly and yearly attendance exports include payroll formulas and the daily report is selectable by date
    await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="day"]').click()); await p.waitForTimeout(150);
    await p.evaluate(() => { const d = document.getElementById('att-date'); d.value = '2026-10-28'; d.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForSelector('[data-act="xlsx-att-day"]');
    await p.evaluate(() => document.querySelector('[data-act="xlsx-att-day"]').click());
    await p.waitForFunction(() => window.__dl.includes('كشف-الحضور-اليومي-2026-10-28.xlsx'), null, { timeout: 5000 });
    const dailyPay = await p.evaluate(() => {
      const sheet = window.__xl.rows['كشف اليوم'], row = Object.values(sheet).find((r) => r[1] === 'موظف ثانٍ');
      const absent = Object.values(sheet).find((r) => r[1] === 'موظف ثالث');
      const early = Object.values(sheet).find((r) => r[1] === 'موظفة رابعة');
      return row && { headers: [sheet[8][10], sheet[8][11], sheet[8][12], sheet[8][13], sheet[8][14], sheet[8][15], sheet[8][16]], values: [row[10], row[11], row[12], row[13], row[14], row[15], row[16]], absent: absent && { status: absent[2], deduction: absent[13], net: absent[16] }, early: early && { lateMin: early[6], earlyMin: early[7], deduction: early[12] } };
    });
    if (!dailyPay || dailyPay.headers[0] !== 'أجر الساعة' || dailyPay.headers[1] !== 'راتب اليوم' || dailyPay.headers[2] !== 'خصم التأخير ×2' || dailyPay.headers[3] !== 'خصم إجازة بلا راتب' ||
      dailyPay.headers[4] !== 'قيمة الإضافي' || dailyPay.headers[5] !== 'اقتطاع الضمان اليومي' || dailyPay.headers[6] !== 'صافي اليوم' ||
      Math.abs(dailyPay.values[0] - 2.5) > 0.001 || Math.abs(dailyPay.values[1] - 21) > 0.001 || Math.abs(dailyPay.values[2] - 1.333) > 0.001 || Math.abs(dailyPay.values[3]) > 0.001 ||
      Math.abs(dailyPay.values[4] - 2.344) > 0.001 || Math.abs(dailyPay.values[5] - 1.575) > 0.001 || Math.abs(dailyPay.values[6] - 20.436) > 0.001 ||
      !dailyPay.absent || !dailyPay.absent.status.includes('غائب') || Math.abs(dailyPay.absent.deduction) > 0.001 || Math.abs(dailyPay.absent.net - 19.425) > 0.001 ||
      !dailyPay.early || dailyPay.early.lateMin !== 0 || dailyPay.early.earlyMin !== 10 || Math.abs(dailyPay.early.deduction) > 0.001)
      errs.push(label + ': daily attendance payroll values ' + JSON.stringify(dailyPay));
    await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="month"]').click()); await p.waitForTimeout(150);
    await p.evaluate(() => { const m = document.getElementById('att-month'); m.value = '2026-10'; m.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('[data-act="xlsx-att"]').click());
    await p.waitForFunction(() => window.__dl.some((x) => x.startsWith('تقرير-الحضور-2026-10')), null, { timeout: 5000 });
    const monthHeaders = await p.evaluate(() => Object.values(window.__xl.rows['الملخص'][8]));
    if (!['أجر الساعة', 'الراتب الكامل (أساسي + علاوات)', 'إجمالي المستحقات', 'قيمة الإضافي', 'مجموع الخصومات', 'اقتطاع الضمان', 'صافي الراتب'].every((x) => monthHeaders.includes(x)))
      errs.push(label + ': monthly attendance export is missing payroll columns ' + JSON.stringify(monthHeaders));
    const monthSummary = await p.evaluate(() => {
      const row = Object.values(window.__xl.rows['الملخص']).find((r) => r[1] === 'موظف ثانٍ');
      return row && { gross: row[14], ded: row[16], net: row[18] };
    });
    if (!monthSummary || Math.abs(monthSummary.gross - monthSummary.ded - monthSummary.net) > 0.001)
      errs.push(label + ': monthly attendance report totals do not reconcile ' + JSON.stringify(monthSummary));
    await p.evaluate(() => document.querySelector('[data-act="att-tab"][data-v="year"]').click()); await p.waitForTimeout(150);
    await p.evaluate(() => { const y = document.getElementById('att-year'); y.value = '2027'; y.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => document.querySelector('[data-act="xlsx-att-year"]') && document.querySelector('[data-act="xlsx-att-year"]').disabled && document.querySelector('#view').textContent.includes('لا توجد سجلات بصمة أو تعديلات حضور محفوظة لهذه السنة'), null, { timeout: 5000 });
    await p.evaluate(() => { const y = document.getElementById('att-year'); y.value = '2026'; y.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => document.querySelector('[data-act="xlsx-att-year"]') && !document.querySelector('[data-act="xlsx-att-year"]').disabled, null, { timeout: 5000 });
    await p.evaluate(() => document.querySelector('[data-act="xlsx-att-year"]').click());
    await p.waitForFunction(() => window.__dl.includes('كشف-الدوام-السنوي-2026.xlsx'), null, { timeout: 5000 });
    const annualHeaders = await p.evaluate(() => Object.values(window.__xl.rows['الملخص السنوي'][8]));
    if (!['أجر الساعة', 'الراتب الكامل (أساسي + علاوات)', 'إجمالي المستحقات', 'قيمة الإضافي', 'مجموع الخصومات', 'اقتطاع الضمان', 'صافي الراتب'].every((x) => annualHeaders.includes(x)))
      errs.push(label + ': annual attendance export is missing payroll columns ' + JSON.stringify(annualHeaders));
    const annualSummary = await p.evaluate(() => {
      const row = Object.values(window.__xl.rows['الملخص السنوي']).find((r) => r[1] === 'موظف ثانٍ');
      return row && { gross: row[15], ded: row[17], net: row[19] };
    });
    if (!annualSummary || Math.abs(annualSummary.gross - annualSummary.ded - annualSummary.net) > 0.001)
      errs.push(label + ': annual attendance report totals do not reconcile ' + JSON.stringify(annualSummary));
    // voice task: speech → form fields → saved task → WhatsApp link to the employee in charge → one-press status
    await p.goto('http://app.local/#tasks'); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector(matchMedia('(max-width: 860px)').matches ? '#tabbar [data-act="task-voice"]' : '#view [data-act="task-voice"]').click());
    await p.waitForTimeout(200);
    const said = await p.evaluate(() => {
      const say = (...parts) => window.__sr.onresult({ results: parts.map((t) => [{ transcript: t }]) });
      const a = 'إقرار ضريبة الدخل', b = a + ' لمؤسسة تجريبية عن سنة 2023 و2024', c = b + ' المسؤول موظف أول بكرة الساعة عشرة مستعجل';
      say(a); say(a, b); say(a, b, c); // Android Chrome repeats what it already heard
      window.__sr.stop();
      const f = document.getElementById('mform').elements, d = new Date(); d.setDate(d.getDate() + 1);
      const tomorrow = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      return { title: f.title.value, emp: f.employee_id.value, client: f.client_id.value, due: f.due.value === tomorrow, time: f.time.value, years: f.years.value, pr: f.priority.value, cat: f.category.value, mic: document.getElementById('voice-mic').getAttribute('aria-pressed') };
    });
    const want = { title: 'إقرار ضريبة الدخل لمؤسسة تجريبية عن سنة 2023 و2024', emp: 'emp-02', client: 'c1', due: true, time: '10:00', years: '2023، 2024', pr: 'urgent', cat: 'إقرار ضريبة الدخل', mic: 'false' };
    if (JSON.stringify(said) !== JSON.stringify(want)) errs.push(label + ': voice task filled ' + JSON.stringify(said));
    await p.evaluate(() => document.getElementById('msubmit').click()); await p.waitForTimeout(800);
    const wa = await p.evaluate(() => { const a = document.getElementById('wa-go'), x = window.__T.tasks.find((r) => r.data.title.includes('2023')); return { href: a ? a.href : '', saved: x ? { id: x.id, ...x.data } : null }; });
    const msg = decodeURIComponent(wa.href.split('?text=')[1] || '');
    const calOk = wa.saved && /^[0-9a-f]{32}$/.test(wa.saved.cal_token || '') && msg.includes('http://app.local/cal.html?k=' + encodeURIComponent(wa.saved.id || '') + '&t=' + wa.saved.cal_token);
    if (!wa.href.startsWith('https://wa.me/962790000002?text=') || !['مرحباً موظف', 'إقرار ضريبة الدخل', 'مؤسسة تجريبية للتجارة', '12345678', '2023، 2024', '10:00', 'عاجلة', 'أضف الموعد لتقويم هاتفك'].every((w) => msg.includes(w)) || !wa.saved || wa.saved.years !== '2023، 2024' || wa.saved.time !== '10:00' || !calOk)
      errs.push(label + ': WhatsApp notice ' + JSON.stringify({ href: wa.href.slice(0, 60), msg, saved: wa.saved }));
    const after = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), row = () => window.__T.tasks.find((r) => r.data.title.includes('2023'));
      const a = document.getElementById('wa-go'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); // the link itself would leave for WhatsApp
      await wait(700);
      const id = row().id, noted = !!row().data.wa_at && !document.querySelector('.modal');
      if (matchMedia('(max-width: 860px)').matches) { document.querySelector('details[data-k="task:' + id + '"] > summary').click(); document.querySelector('[data-act="task-set"][data-id="' + id + '"][data-f="status"][data-v="done"]').click(); }
      else { const s = document.getElementById('task-st-' + id); s.value = 'done'; s.dispatchEvent(new Event('change', { bubbles: true })); }
      await wait(400);
      return { noted, status: row().data.status };
    });
    if (!after.noted || after.status !== 'done') errs.push(label + ': after the notice ' + JSON.stringify(after));
    // printed documents open in the preview: payslips one A4 sheet per employee, the leave form one sheet
    const sheets = async (open) => { await p.evaluate(open); await p.waitForTimeout(300); const n = await p.$$eval('.doc-wrap .lvdoc > .sheet', (x) => x.length); await p.evaluate(() => document.querySelector('[data-act="modal-close"]').click()); return n; };
    await p.goto('http://app.local/#payroll'); await p.waitForTimeout(500);
    const rows = await p.$$eval('[data-act="pay-slip"]', (x) => x.length);
    let n = await sheets(() => document.querySelector('[data-act="slips-all"]').click());
    if (!rows || n !== rows) errs.push(label + ': all payslips gave ' + n + ' sheets for ' + rows + ' employees');
    n = await sheets(() => { document.querySelector('[data-act="pay-slip"]').click(); document.querySelector('[data-act="slip-dl"]').click(); });
    if (n !== 1) errs.push(label + ': one payslip gave ' + n + ' sheets');
    await p.goto('http://app.local/#leaves'); await p.waitForTimeout(500);
    n = await sheets(() => document.querySelector('[data-act="leave-print"]').click());
    if (n !== 1) errs.push(label + ': leave form gave ' + n + ' sheets');
    // board membership: its own statement, title and net in figures and words
    await p.goto('http://app.local/#payroll'); await p.waitForTimeout(500);
    const board = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const row = document.querySelector('[data-act="board-edit"]');
      if (!row) return { row: false };
      row.click(); await wait(300);
      document.querySelector('.modal [data-act="board-dl"]').click(); await wait(400);
      const sheets = document.querySelectorAll('.doc-wrap .lvdoc > .sheet');
      const txt = sheets[0] ? sheets[0].textContent : '';
      document.querySelector('[data-act="modal-close"]').click();
      return { row: true, n: sheets.length, title: txt.includes('كشف صرف عضوية مجلس إدارة'), net: txt.includes('1,160.000') && txt.includes('ألف ومئة وستون ديناراً أردنياً'), hourly: txt.includes('أجر الساعة') };
    });
    if (!board.row || board.n !== 1 || !board.title || !board.net || board.hourly) errs.push(label + ': board statement ' + JSON.stringify(board));
    // task reminders: the settings card, and its hour is kept in the settings
    await p.goto('http://app.local/#config'); await p.waitForTimeout(600);
    const rem = await p.evaluate(async () => {
      const card = document.getElementById('push-card'), sel = document.getElementById('remind-hour');
      if (!card || !sel) return { card: !!card, sel: !!sel };
      sel.value = '10'; sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 400));
      const row = (window.__T.settings || []).find((x) => x.id === 'main');
      return { hour: row && row.data.remind_hour, text: document.getElementById('push-card').textContent.includes('10:00') };
    });
    if (rem.hour !== 10 || !rem.text) errs.push(label + ': reminder settings ' + JSON.stringify(rem));
    await p.waitForSelector('[data-act="backup"]');
    await p.click('[data-act="backup"]');
    await p.waitForFunction(() => window.__dl.some((x) => x.startsWith('نسخة-احتياطية-الألفية-')), null, { timeout: 5000 });
    const backup = await p.evaluate(async () => JSON.parse(await window.__blobs[window.__blobs.length - 1].text()));
    if (!backup.employee_departures || backup.employee_departures.length !== 1 || backup.employee_departures[0].id !== 'legacy-dep' ||
      !backup.departure_permissions || backup.departure_permissions.length !== 2)
      errs.push(label + ': backup did not retain legacy events and new permissions ' + JSON.stringify({ legacy: backup.employee_departures, permissions: backup.departure_permissions }));
    // the employee's calendar page from the WhatsApp link: details, two calendar buttons, no sideways scroll; a wrong link says so
    await p.goto('http://app.local/cal.html?k=tk-cal&t=0123456789abcdef0123456789abcdef'); await p.waitForTimeout(500);
    if (outDir) await p.screenshot({ path: path.join(outDir, label + '-cal.png'), fullPage: true });
    const cal = await p.evaluate(() => ({ h1: (document.querySelector('h1') || {}).textContent || '', btns: [...document.querySelectorAll('.btns .btn')].map((a) => a.getAttribute('href')), wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    if (!cal.h1.includes('تقديم إقرار') || cal.btns.length !== 2 || !cal.btns.some((h) => /task-cal\?k=tk-cal&t=0123456789abcdef0123456789abcdef&f=ics$/.test(h)) || !cal.btns.some((h) => h.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE') && h.includes('dates=20261124T100000/20261124T110000') && h.includes('ctz=Asia/Amman')) || cal.wide)
      errs.push(label + ': calendar page ' + JSON.stringify(cal));
    await p.goto('http://app.local/cal.html?k=tk-gone&t=0123456789abcdef0123456789abcdef'); await p.waitForTimeout(400);
    if (!(await p.textContent('main')).includes('لم نجد هذه المهمة')) errs.push(label + ': calendar page with a wrong link');
    await p.close();
  }
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('smoke: every page loaded on desktop and phone with no JavaScript errors');
})();
