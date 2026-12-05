import assert from 'node:assert/strict';
import {
  buildInitialDataset,
  computeRecordFormulas,
  computeFinanceSummary,
  expandHolidaysForYear,
  getHolidaysInPeriod,
  INITIAL_BENEFIT_CONFIG,
  INITIAL_HOLIDAYS,
} from './src/data/initialPayrollData.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('Initial dataset loads 8 sites, employees, holidays, and records', () => {
  const data = buildInitialDataset();
  assert.equal(data.sites.length, 8);
  assert.ok(data.employees.length > 50);
  assert.equal(data.holidays.length, 19);
  assert.ok(data.records.length > 100);
});

test('Finance summary matches Excel GCash & Cash totals', () => {
  const data = buildInitialDataset();
  const summary = computeFinanceSummary(data.sites, data.records);
  assert.equal(summary.gcash.totals.gross_pay, 433635);
  assert.equal(summary.gcash.totals.office_vale_deduction, 15500);
  assert.equal(summary.gcash.totals.deducted_to_gcash, 418135);
  assert.equal(summary.cash.totals.gross_pay, 43850);
  assert.equal(summary.cash.totals.net_pay, 43639);
});

test('Night Shift checkbox (+10%) auto-computes hours and adds to Gross & Net', () => {
  const rec = computeRecordFormulas(
    {
      daily_rate: 800,
      days_worked: 5,
      ot_hours: 0,
      is_night_shift: true,
      gcash_charge: 0,
      total_office_vale: 0,
      office_vale_deduction: 0,
      phic_contribution: 0,
    },
    INITIAL_BENEFIT_CONFIG
  );
  assert.equal(rec.regular_amount, 4000);
  assert.equal(rec.night_diff_hours, 40);
  assert.equal(rec.night_diff_amount, 400);
  assert.equal(rec.gross_pay, 4400);
  assert.equal(rec.net_pay, 4400);
});

test('Fixed Calendar Holidays appear in future years (e.g. 2028, 2045) and support edits', () => {
  const h2028 = expandHolidaysForYear(INITIAL_HOLIDAYS, 2028);
  assert.equal(h2028.length, 19);
  assert.ok(h2028.some((h) => h.date === '2028-11-01' && h.holiday_type === 'SPECIAL'));
  assert.ok(h2028.some((h) => h.date === '2028-12-25' && h.holiday_type === 'REGULAR'));

  const h2045 = expandHolidaysForYear(INITIAL_HOLIDAYS, 2045);
  assert.ok(h2045.some((h) => h.date === '2045-01-01' && h.name === "New Year's Day"));
});

test('Calendar detects Special Non-Working (+30%) in period and adds +30% to worked employees', () => {
  // Example cutoff with 1 Special Non-Working Day (Dec 8, 2026)
  const periodHol = getHolidaysInPeriod(INITIAL_HOLIDAYS, '2026-12-06', '2026-12-12');
  assert.equal(periodHol.length, 1);
  assert.equal(periodHol[0].name, 'Feast of the Immaculate Conception');
  assert.equal(periodHol[0].holiday_type, 'SPECIAL');

  const specCount = periodHol.filter((h) => h.holiday_type === 'SPECIAL' && h.auto_apply !== false).length;
  assert.equal(specCount, 1);

  // Worker with daily_rate = 1000, worked 5 days -> should get +300 (30% of 1000) added to pay
  const workedRec = computeRecordFormulas(
    {
      daily_rate: 1000,
      days_worked: 5,
      spec_holiday_days: specCount,
    },
    INITIAL_BENEFIT_CONFIG
  );
  assert.equal(workedRec.regular_amount, 5000);
  assert.equal(workedRec.spec_holiday_amount, 300);
  assert.equal(workedRec.gross_pay, 5300);
  assert.equal(workedRec.net_pay, 5300);

  // Unworked worker (days_worked = 0) -> spec_holiday_days = 0 (no +30% premium)
  const unworkedRec = computeRecordFormulas(
    {
      daily_rate: 1000,
      days_worked: 0,
      spec_holiday_days: 0,
    },
    INITIAL_BENEFIT_CONFIG
  );
  assert.equal(unworkedRec.spec_holiday_amount, 0);
  assert.equal(unworkedRec.gross_pay, 0);
});

test('Active cutoff (Oct 30 - Nov 5, 2026) detects Nov 1 & Nov 2 (+30% each = +60% total)', () => {
  const activeHol = getHolidaysInPeriod(INITIAL_HOLIDAYS, '2026-10-30', '2026-11-05');
  assert.equal(activeHol.length, 2);
  assert.deepEqual(
    activeHol.map((h) => h.date),
    ['2026-11-01', '2026-11-02']
  );

  const worker = computeRecordFormulas(
    {
      daily_rate: 600,
      days_worked: 5,
      spec_holiday_days: activeHol.length,
    },
    INITIAL_BENEFIT_CONFIG
  );
  // 5 * 600 = 3000 regular; 2 * (600 * 0.30 = 180) = 360 special holiday -> 3360 gross
  assert.equal(worker.regular_amount, 3000);
  assert.equal(worker.spec_holiday_amount, 360);
  assert.equal(worker.gross_pay, 3360);
});

test('Regular Holiday (Double Pay) & Paid Holiday (100%) compute accurately', () => {
  const rec = computeRecordFormulas(
    {
      daily_rate: 600,
      days_worked: 5,
      reg_holiday_days: 1,
      paid_holiday_days: 1,
    },
    INITIAL_BENEFIT_CONFIG
  );
  assert.equal(rec.regular_amount, 3000);
  assert.equal(rec.reg_holiday_amount, 600);
  assert.equal(rec.paid_holiday_amount, 600);
  assert.equal(rec.gross_pay, 4200);
});

test('HR Benefits Module auto-deducts uniform PHIC, SSS, HDMF for enrolled employees and skips unenrolled', () => {
  const customCfg = {
    ...INITIAL_BENEFIT_CONFIG,
    phic_contribution_default: 300,
    sss_contribution_default: 500,
    hdmf_contribution_default: 200,
    gcash_charge_default: 20,
  };

  // Enrolled in PHIC + SSS + HDMF
  const enrolledEmp = { id: 1, has_phic: true, has_sss: true, has_hdmf: true, has_gcash_charge: true };
  // Not enrolled in any benefits
  const unenrolledEmp = { id: 2, has_phic: false, has_sss: false, has_hdmf: false, has_gcash_charge: false };

  const syncBenefitsToRecord = (rec, emp, cfg) =>
    computeRecordFormulas(
      {
        ...rec,
        phic_contribution: emp.has_phic ? cfg.phic_contribution_default : 0,
        sss_contribution: emp.has_sss ? cfg.sss_contribution_default : 0,
        hdmf_contribution: emp.has_hdmf ? cfg.hdmf_contribution_default : 0,
        gcash_charge: rec.payment_method === 'GCASH' && emp.has_gcash_charge ? cfg.gcash_charge_default : 0,
      },
      cfg
    );

  const recEnrolled = syncBenefitsToRecord(
    { daily_rate: 700, days_worked: 5, payment_method: 'GCASH' },
    enrolledEmp,
    customCfg
  );
  // Gross = 3500 + 20 = 3520; Deductions = 300 + 500 + 200 = 1000; Net = 2520
  assert.equal(recEnrolled.gross_pay, 3520);
  assert.equal(recEnrolled.total_deductions, 1000);
  assert.equal(recEnrolled.net_pay, 2520);

  const recUnenrolled = syncBenefitsToRecord(
    { daily_rate: 700, days_worked: 5, payment_method: 'CASH' },
    unenrolledEmp,
    customCfg
  );
  assert.equal(recUnenrolled.total_deductions, 0);
  assert.equal(recUnenrolled.net_pay, 3500);
});

console.log(`\nTotal frontend & calendar tests passed: ${passed}`);
