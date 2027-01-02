// Calculation tests for the /*PURE-START*/ … /*PURE-END*/ block of index.html.
// Run: node tests/calc.test.js   (no dependencies)
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const pure = html.slice(html.indexOf('/*PURE-START*/'), html.indexOf('/*PURE-END*/'));
const P = new Function(pure + '\nreturn { mergeSettings, evalDay, monthSummary, summarizeAttendanceRows, payrollRow, attendanceReportPayroll, leaveBalance, collapsePunches, fpIds, fieldPeriodOn, parseTaskSpeech, waNumber, amountWordsJOD };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('normal week: grace, late, missing, early, overtime, work on Friday', () => {
  const settings = P.mergeSettings(null);
  settings.fill_missing = false; // the raw rule; filling a missing punch is tested below
  const emp = { id: 'e1', name: 'موظف', basic_salary: 600, allowances: 50, ssc: true };
  const days = {
    '2026-10-03': { rec: { e1: { p: ['08:40', '18:30'] } } }, // Sat: 10 min late is within grace; 60 min overtime
    '2026-10-04': { rec: { e1: { p: ['08:50', '17:30'] } } }, // Sun: 20 min late
    '2026-10-05': { rec: { e1: { p: ['08:30'] } } },          // Mon: one punch only
    '2026-10-06': { rec: { e1: { p: ['08:30', '16:30'] } } }, // Tue: left 60 min early
    '2026-10-08': { rec: { e1: { p: ['08:25', '15:10'] } } }, // Thu (ends 14:30): 40 min overtime
    '2026-10-09': { rec: { e1: { p: ['10:00', '13:00'] } } }, // Fri (off): 180 min paid at the off-day rate
  };
  const ctx = { settings, days, leaves: [] };
  const d = (date) => P.evalDay(ctx, emp, date, '2026-10-31', 600);
  assert.equal(d('2026-10-03').status, 'present'); assert.equal(d('2026-10-03').late, 0); assert.equal(d('2026-10-03').ot, 60);
  assert.equal(d('2026-10-04').status, 'late'); assert.equal(d('2026-10-04').late, 20);
  assert.equal(d('2026-10-05').status, 'missing');
  assert.equal(d('2026-10-06').early, 60);
  assert.equal(d('2026-10-08').ot, 40);
  assert.equal(d('2026-10-09').otOff, 180);
});

test('attendance summary totals late minutes and separates holiday overtime while excluding untracked dates', () => {
  const settings = P.mergeSettings({ start_date: '2026-10-27' });
  const emp = { id: 'e1', name: 'موظف' };
  const ctx = { settings, leaves: [], days: {
    '2026-10-26': { rec: { e1: { p: ['09:10', '17:30'] } } },
    '2026-10-27': { rec: { e1: { p: ['09:10', '17:30'] } } },
    '2026-10-30': { rec: { e1: { p: ['09:00', '10:00'] } } },
  } };
  const rows = ['2026-10-26', '2026-10-27', '2026-10-30'].map((d) => P.evalDay(ctx, emp, d, '2026-12-28', 600));
  const summary = P.summarizeAttendanceRows(rows);
  assert.equal(summary.work, 1);
  assert.equal(summary.lateCount, 1);
  assert.equal(summary.lateMin, 40);
  assert.equal(summary.ot, 0);
  assert.equal(summary.otOff, 60);
});

test('attendance report doubles lateness only and excludes absence and early-departure deductions without changing payroll', () => {
  const settings = P.mergeSettings({ start_date: '2026-10-04', grace: 15, ded_absence: true, ded_late: true, ssc_emp: 0 });
  const emp = { id: 'e1', basic_salary: 600, allowances: 0, ssc: false };
  const ctx = { settings, leaves: [{ employee_id: 'e1', type: 'unpaid', status: 'approved', start: '2026-10-05', end: '2026-10-05' }], days: {
    '2026-10-04': { rec: { e1: { p: ['08:50', '17:20'] } } },
    '2026-10-06': { rec: { e1: { p: ['08:30', '17:30'] } } },
    '2026-10-08': { rec: { e1: { p: ['08:30', '17:30'] } } },
  } };
  const payroll = P.payrollRow(ctx, emp, '2026-10', { tax: 5, advance: 2, other: 3 }, '2026-10-08', 1200);
  assert.equal(payroll.absDed, 20);
  assert.equal(payroll.unpaidDed, 20);
  assert.equal(payroll.lateMin, 30); // 20 late + 10 early
  assert.equal(payroll.lateDed, 1.25); // payroll keeps the existing single-rate calculation
  assert.equal(payroll.ded, 51.25);
  const before = { ...payroll };
  assert.deepEqual(P.attendanceReportPayroll(payroll, 20, true), { lateDed: 1.667, ded: 31.667, net: Math.round((payroll.gross - 31.667) * 1000) / 1000 });
  assert.deepEqual(payroll, before);
  assert.deepEqual(P.attendanceReportPayroll(payroll, 20, false), { lateDed: 0, ded: 30, net: Math.round((payroll.gross - 30) * 1000) / 1000 });
});

test('double presses within punch_gap count once', () => {
  assert.deepEqual(P.collapsePunches(['08:52', '08:53', '17:28'], 10), ['08:52', '17:28']);
  assert.deepEqual(P.collapsePunches(['08:52', '08:53'], 10), ['08:52']);
  const ctx = { settings: P.mergeSettings({ start_date: '2026-10-20' }), leaves: [], days: { '2026-10-28': { rec: { m: { p: ['08:54', '08:55'] } } } } };
  const r = P.evalDay(ctx, { id: 'm', name: 'م' }, '2026-10-28', '2026-10-28', 600);
  assert.equal(r.in, '08:54'); assert.ok(!r.out, 'second press must not become the leaving time');
});

test('several device numbers per employee', () => {
  assert.deepEqual(P.fpIds('11, 1'), ['11', '1']);
  assert.deepEqual(P.fpIds('011،1 ;3'), ['11', '1', '3']);
  assert.deepEqual(P.fpIds(''), []);
});

test('standing field-work period', () => {
  const settings = P.mergeSettings({ start_date: '2026-10-27', holidays: [{ date: '2026-12-25', name: 'عطلة' }] });
  const emp = { id: 'r', name: 'موظفة', basic_salary: 450, field_from: '2026-10-28', field_to: '2026-12-31' };
  const days = {
    '2026-10-27': { rec: { r: { p: ['09:30', '17:40'] } } },               // before the period: normal (late)
    '2026-10-28': { rec: { r: { p: ['10:10'] } } },                        // inside: field work even with a late punch
    '2026-11-03': { rec: { r: { p: ['09:20', '17:35'], mark: 'office' } } }, // the day switched back to the fingerprint
  };
  const leaves = [{ employee_id: 'r', type: 'annual', status: 'approved', start: '2026-11-05', end: '2026-11-05', days: 1 }];
  const ctx = { settings, days, leaves };
  const s = (date) => P.evalDay(ctx, emp, date, '2026-12-31', 600).status;
  assert.equal(s('2026-10-27'), 'late');
  assert.equal(s('2026-10-28'), 'field');
  assert.equal(s('2026-10-29'), 'field');
  assert.equal(s('2026-10-30'), 'off');      // Friday stays off
  assert.equal(s('2026-11-03'), 'late');     // 'office' override
  assert.equal(s('2026-11-05'), 'leave');    // leave wins
  assert.equal(s('2026-12-25'), 'holiday');  // holiday stays a holiday
  assert.equal(P.fieldPeriodOn(emp, '2027-01-02'), false);
});

test('emergency leave stays separate from annual balance and paid leave is not absence or unpaid', () => {
  const settings = P.mergeSettings(null);
  const emp = { id: 'e1', annual_days: 14, carry: 1 };
  const ctx = { settings, days: {}, leaves: [
    { employee_id: 'e1', type: 'annual', status: 'approved', start: '2026-11-02', end: '2026-11-03', days: 2 },
    { employee_id: 'e1', type: 'emergency', status: 'approved', start: '2026-11-04', end: '2026-11-06', days: 3 },
    { employee_id: 'e1', type: 'emergency', status: 'pending', start: '2026-11-07', end: '2026-11-07', days: 1 },
    { employee_id: 'e1', type: 'emergency', status: 'rejected', start: '2026-11-08', end: '2026-11-08', days: 1 },
  ] };
  const balance = P.leaveBalance(ctx, emp, '2026', '2026-12-01');
  assert.equal(balance.annual, 2);
  assert.equal(balance.emergency, 3);
  assert.equal(balance.left, 13);
  const day = P.evalDay({ settings, days: {}, leaves: [ctx.leaves[1]] }, emp, '2026-11-04', '2026-12-01', 600);
  const summary = P.summarizeAttendanceRows([day]);
  assert.equal(day.status, 'leave');
  assert.equal(summary.absent, 0);
  assert.equal(summary.unpaid, 0);
  assert.equal(summary.leave, 1);

  const opened = P.leaveBalance({ ...ctx, leaves: ctx.leaves.slice(0, 2) }, {
    ...emp, leave_open_balance: 8, leave_open_date: '2026-10-31',
  }, '2026', '2026-12-01');
  assert.equal(opened.annual, 2);
  assert.equal(opened.left, Math.round((opened.base + opened.earned - 2) * 100) / 100);
});

test('a missing punch takes the start or the end of the working day', () => {
  const settings = P.mergeSettings(null);
  assert.equal(settings.fill_missing, true);
  const emp = { id: 'e1', name: 'موظف', basic_salary: 600 };
  const days = {
    '2026-11-07': { rec: { e1: { p: ['09:01'] } } },          // Sat: arrived, left for a client, never came back
    '2026-11-08': { rec: { e1: { p: ['17:33'] } } },          // Sun: a client first, punched only on leaving
    '2026-11-09': { rec: { e1: { p: ['08:40', '11:10'] } } }, // Mon: punched again leaving for a client at 11:10
    '2026-11-10': { rec: { e1: { p: ['13:20', '17:40'] } } }, // Tue: came in from a client after midday
    '2026-11-12': { rec: { e1: { p: ['14:30'] } } },          // Thu (ends 14:30): only the exit
    '2026-11-14': { rec: { e1: { p: ['08:50'] } } },          // today
    '2026-11-15': { rec: { e1: { p: ['17:34'], in: '08:34' } } }, // arrival corrected by hand, exit from the device
  };
  const ctx = { settings, days, leaves: [] };
  const d = (date, now) => P.evalDay(ctx, emp, date, '2026-11-14', now == null ? 600 : now);
  const has = (r, want) => { for (const k of Object.keys(want)) assert.equal(r[k], want[k], k + ' on ' + r.date); };
  has(d('2026-11-07'), { status: 'late', in: '09:01', out: '17:30', filled: 'out', late: 31, early: 0, ot: 0, worked: 509 }); // a real late arrival stays late
  has(d('2026-11-08'), { status: 'present', in: '08:30', out: '17:33', filled: 'in', late: 0, ot: 0 });
  has(d('2026-11-09'), { status: 'present', in: '08:40', out: '17:30', filled: 'out', early: 0 });
  has(d('2026-11-10'), { status: 'present', in: '08:30', out: '17:40', filled: 'in', late: 0 });
  has(d('2026-11-12'), { status: 'present', in: '08:30', out: '14:30', filled: 'in', early: 0 });
  has(P.evalDay(ctx, emp, '2026-11-15', '2026-11-16', 600), { status: 'present', in: '08:34', out: '17:34', filled: undefined, worked: 540 });
  has(d('2026-11-11'), { status: 'absent' });                                            // no punch at all is still an absence
  has(d('2026-11-14', 600), { status: 'inside', out: null });                             // the day is not over yet
  has(d('2026-11-14', 1060), { status: 'late', out: '17:30', filled: 'out', late: 20 }); // after 17:30 it is filled
  settings.fill_missing = false;
  has(d('2026-11-07'), { status: 'missing', out: null });
  has(d('2026-11-08'), { status: 'missing', in: '17:33' });
});

test('voice task: a spoken sentence becomes the task fields', () => {
  // invented people and companies; the shapes (shared middle names, a family name a client also carries) are the ones that matter
  const employees = [
    { id: 'e1', name: 'حسن صالح العلي', active: false },
    { id: 'e2', name: 'سامر خليل محمد الحلبي' }, { id: 'e3', name: 'محمد خليل محمد أبو حمدان' }, { id: 'e4', name: 'يوسف محمد سالم العمري' },
    { id: 'e5', name: 'هبة مأمون يوسف النمر' }, { id: 'e6', name: 'دينا مأمون يوسف النمر' }, { id: 'e7', name: 'سلمى حسن صالح العلي' }, { id: 'e8', name: 'ريم موسى خليل الصباغ' },
  ];
  const clients = [
    { id: 'c1', name: 'شركة النور للتجارة ذ.م.م' }, { id: 'c2', name: 'شركة خالد النجار للخضار والفواكه' }, { id: 'c3', name: 'شركة محمد النجار وشركاه' }, { id: 'c4', name: 'مؤسسة السلام الزراعية' },
    { id: 'c5', name: 'شركة أحمد الخطيب لتجارة المواد الغذائية' }, { id: 'c6', name: 'مؤسسة محمود سعيد للتجارة' }, { id: 'c7', name: 'شركة الأمل لصناعة البلاستيك' }, { id: 'c8', name: 'شركة عمر وليد الخطيب وشريكه' },
    { id: 'c9', name: 'نصر علي أبو حمدان' }, { id: 'c10', name: 'يوسف إسماعيل غزال' },
  ];
  const say = (text) => P.parseTaskSpeech(text, { today: '2026-11-14', employees, clients }); // a Saturday
  const has = (r, want) => { for (const k of Object.keys(want)) assert.deepEqual(r[k], want[k], k + ' in «' + r.title + '»'); };

  has(say('مهمة لسامر: إقرار ضريبة الدخل لشركة النور للتجارة عن سنة 2023 و 2024 يوم الأحد الساعة عشرة مستعجل'),
    { title: 'إقرار ضريبة الدخل لشركة النور للتجارة عن سنة 2023 و 2024', employee_id: 'e2', client_id: 'c1', due: '2026-11-15', time: '10:00', years: [2023, 2024], priority: 'urgent', category: 'إقرار ضريبة الدخل' });
  has(say('يوسف يقدم إقرار المبيعات لمؤسسة السلام بكرة'), { title: 'يقدم إقرار المبيعات لمؤسسة السلام', employee_id: 'e4', client_id: 'c4', due: '2026-11-15', time: '', priority: 'normal', category: 'إقرار ضريبة المبيعات' });
  has(say('تدقيق حسابات شركة الأمل سنة 2022 المسؤول دينا موعد التسليم 20/11'), { title: 'تدقيق حسابات شركة الأمل سنة 2022', employee_id: 'e6', client_id: 'c7', due: '2026-11-20', years: [2022] });
  // «9-10» is a sales-tax period, not the 9th of October; «الساعة 2» in office hours is the afternoon
  has(say('إقرار المبيعات لشهري 9-10 لشركة خالد النجار، المسؤولة هبة، بعد بكرا الساعة 2 ونص'), { title: 'إقرار المبيعات لشهري 9-10 لشركة خالد النجار', employee_id: 'e5', client_id: 'c2', due: '2026-11-16', time: '14:30' });
  // two clients share the family name: neither is guessed, both are offered
  const two = say('ريم تجهز القوائم المالية لشركة النجار للسنوات من 2021 إلى 2024 يوم الخميس الجاي ضروري');
  has(two, { employee_id: 'e8', client_id: '', due: '2026-11-19', years: [2021, 2022, 2023, 2024], priority: 'urgent', category: 'القوائم المالية' });
  assert.deepEqual(two.clientAlt.slice().sort(), ['c2', 'c3']);
  has(say('اقتطاعات الرواتب كل شهر لشركة أحمد الخطيب على هبة آخر الشهر'), { title: 'اقتطاعات الرواتب لشركة أحمد الخطيب', employee_id: 'e5', client_id: 'c5', due: '2026-11-30', recur: 'monthly' });
  has(say('سجل مهمة جديدة براءة ذمة لشركة عمر الخطيب عن ألفين وثلاثة وعشرين المسؤول سلمى بعد ٣ أيام مهم جدا'), { employee_id: 'e7', client_id: 'c8', due: '2026-11-17', years: [2023], priority: 'high', category: 'معاملة حكومية' });
  has(say('سلمى تدخل فواتير شركة النور 25/12/2026 الساعة 9:30'), { employee_id: 'e7', client_id: 'c1', due: '2026-12-25', time: '09:30', years: [], category: 'مسك الدفاتر والقيود' });
  // an employee and a client carry the same family name
  has(say('محمد أبو حمدان يراجع دائرة الضريبة عن ملف محمود سعيد خمسة عشر تشرين الثاني الساعة 11 الصبح'), { title: 'يراجع دائرة الضريبة عن ملف محمود سعيد', employee_id: 'e3', client_id: 'c6', due: '2026-11-15', time: '11:00', category: 'معاملة حكومية' });
  has(say('المسؤول أبو حمدان تعديل إقرارات 2023 لشركة الأمل'), { title: 'تعديل إقرارات 2023 لشركة الأمل', employee_id: 'e3', client_id: 'c7', years: [2023] });
  has(say('محمد أبو حمدان يجهز ملف نصر أبو حمدان بكرة'), { employee_id: 'e3', client_id: 'c9', due: '2026-11-15' });
  // a first name alone never picks a client; inside a client's own name it is not the employee; no date said means today, flagged
  has(say('يوسف يجهز إقرار الدخل 2024'), { employee_id: 'e4', client_id: '', clientAlt: [], years: [2024] });
  has(say('إقرار دخل يوسف غزال عن 2022 و2023 المسؤول سامر'), { employee_id: 'e2', client_id: 'c10', years: [2022, 2023] });
  has(say('إقرار دخل لمحمد النجار 2025'), { employee_id: '', client_id: 'c3', years: [2025], due: '2026-11-14', dueSaid: false });
  assert.deepEqual(['+962 7 9000 0001', '0790000001', '790000001', '00962790000001', '٠٧٩٠٠٠٠٠٠١', '123'].map(P.waNumber), ['962790000001', '962790000001', '962790000001', '962790000001', '962790000001', '']);
});

test('voice task: greetings are skipped, and a client needs more than one ordinary word', () => {
  const employees = [
    { id: 'e2', name: 'سامر خليل محمد الحلبي' }, { id: 'e3', name: 'محمد خليل محمد أبو حمدان' }, { id: 'e4', name: 'يوسف محمد سالم العمري' },
    { id: 'e5', name: 'هبة مأمون يوسف النمر' }, { id: 'e6', name: 'دينا مأمون يوسف النمر' }, { id: 'e7', name: 'سلمى حسن صالح العلي' },
  ];
  const clients = [
    { id: 'c1', name: 'شركة بستان الخير للخضار والفواكه' }, { id: 'c2', name: 'شركة الأمل لصناعة البلاستيك' }, { id: 'c3', name: 'نصر علي أبو حمدان' },
    { id: 'c4', name: 'يوسف إسماعيل غزال' }, { id: 'c5', name: 'محمد علي محمود الشريف' }, { id: 'c6', name: 'محمود علي محمود الشريف' }, { id: 'c7', name: 'شركة محمود الشريف وإخوانه' },
    { id: 'c8', name: 'عيسى رؤووف الدباغ' }, { id: 'c9', name: 'كريم عيسى رؤوف الدباغ' }, { id: 'c10', name: 'شركة النور للتجارة' },
  ];
  for (let i = 0; i < 500; i++) clients.push({ id: 'f' + i, name: (i % 3 ? 'محمد ' : 'شركة ') + 'اسم' + i + ' احمد علي للتجارة' }); // an office-sized list
  const say = (text) => P.parseTaskSpeech(text, { today: '2026-11-22', employees, clients });
  const has = (r, want) => { for (const k of Object.keys(want)) assert.deepEqual(r[k], want[k], k + ' in «' + r.title + '»'); };
  // «صباح الخير» is not «شركة بستان الخير»; «يا سامر» names the employee; neither stays in the title
  has(say('صباح الخير يا سامر، بدي منك إقرار ضريبة الدخل لشركة الأمل عن 2024'), { employee_id: 'e2', client_id: 'c2', title: 'إقرار ضريبة الدخل لشركة الأمل عن 2024', years: [2024] });
  has(say('صباح الخير'), { title: '', client_id: '', clientAlt: [], employee_id: '' });
  // the whole name said in order wins over a brother who shares most of it
  has(say('مساء الخير، الله يعطيك العافية، هبة بكرة الساعة عشرة كشف التقدير الذاتي لمحمد علي محمود الشريف'), { employee_id: 'e5', client_id: 'c5', time: '10:00', due: '2026-11-23', title: 'كشف التقدير الذاتي لمحمد علي محمود الشريف' });
  has(say('محمد علي محمود الشريف إقرار دخل 2025 على يوسف'), { client_id: 'c5', employee_id: 'e4' }); // a client named first is not the employee «محمد»
  // the employee greeted first is the employee, even when a client shares the first name
  has(say('يعطيك العافية محمد، ملف نصر أبو حمدان، براءة ذمة'), { employee_id: 'e3', client_id: 'c3', title: 'ملف نصر أبو حمدان، براءة ذمة' });
  has(say('السلام عليكم، دينا، إقرار الدخل ليوسف غزال لو سمحتي'), { employee_id: 'e6', client_id: 'c4', title: 'إقرار الدخل ليوسف غزال' });
  // «رؤوف» finds «رؤووف»; a whole name said exactly is picked, and the son with his own first name
  has(say('إقرار الدخل لعيسى رؤوف الدباغ'), { client_id: 'c8', clientAlt: [] });
  has(say('إقرار الدخل لكريم عيسى رؤوف الدباغ'), { client_id: 'c9', clientAlt: [] });
  // a client said clearly is picked with nothing offered beside it; a family name alone offers the family, and only them
  clients.push({ id: 'c11', name: 'شركة سمير وحمادة الدباغ' }, { id: 'c12', name: 'ناديا سمير احمد الدباغ' }, { id: 'c13', name: 'حمادة عبد الله احمد الدباغ' });
  has(say('شركة سمير و حمادة'), { client_id: 'c11', clientAlt: [] });
  has(say('إقرار الدخل لشركة سمير وحمادة الدباغ'), { client_id: 'c11', clientAlt: [] });
  const fam = say('إقرار دخل الدباغ');
  assert.equal(fam.client_id, '');
  assert.deepEqual(fam.clientAlt.slice().sort(), ['c11', 'c12', 'c13', 'c8', 'c9']);
  // one ordinary word picks a client only after «شركة …»
  has(say('سلمى تتابع النور مع الدائرة'), { client_id: '' });
  has(say('سلمى تتابع شركة النور مع الدائرة'), { client_id: 'c10' });
});

test('net salary in words (Jordanian dinars and fils)', () => {
  const w = P.amountWordsJOD;
  assert.equal(w(1568.472), 'ألف وخمسمئة وثمانية وستون ديناراً أردنياً وأربعمئة واثنان وسبعون فلساً');
  assert.equal(w(1), 'دينار أردني واحد');
  assert.equal(w(2), 'ديناران أردنيان');
  assert.equal(w(5), 'خمسة دنانير أردنية');
  assert.equal(w(12.5), 'اثنا عشر ديناراً أردنياً وخمسمئة فلس');
  assert.equal(w(21), 'واحد وعشرون ديناراً أردنياً');
  assert.equal(w(100), 'مئة دينار أردني');
  assert.equal(w(110), 'مئة وعشرة دنانير أردنية');
  assert.equal(w(111), 'مئة وأحد عشر ديناراً أردنياً');
  assert.equal(w(200), 'مئتا دينار أردني');
  assert.equal(w(250.25), 'مئتان وخمسون ديناراً أردنياً ومئتان وخمسون فلساً');
  assert.equal(w(1000), 'ألف دينار أردني');
  assert.equal(w(2000), 'ألفا دينار أردني');
  assert.equal(w(2450), 'ألفان وأربعمئة وخمسون ديناراً أردنياً');
  assert.equal(w(3105.01), 'ثلاثة آلاف ومئة وخمسة دنانير أردنية وعشرة فلوس');
  assert.equal(w(25000), 'خمسة وعشرون ألف دينار أردني');
  assert.equal(w(0.75), 'سبعمئة وخمسون فلساً');
  assert.equal(w(0.001), 'فلس واحد');
  assert.equal(w(0), 'صفر');
});

console.log('\n' + n + ' groups passed');
