import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAnnualReconciliation, calculateMonthlyTer, monthlyTerCategory } from '../src/lib/indonesia-tax.mjs';

const pasal17 = [
  { limit: 60_000_000, ratePercent: 5 },
  { limit: 250_000_000, ratePercent: 15 },
  { limit: 500_000_000, ratePercent: 25 },
  { limit: 5_000_000_000, ratePercent: 30 },
  { limit: 1_000_000_000_000, ratePercent: 35 },
];

test('maps employee PTKP statuses to monthly TER categories', () => {
  assert.equal(monthlyTerCategory('TK/0'), 'A');
  assert.equal(monthlyTerCategory('TK/1'), 'A');
  assert.equal(monthlyTerCategory('TK/2'), 'B');
  assert.equal(monthlyTerCategory('K/0'), 'A');
  assert.equal(monthlyTerCategory('K/2'), 'B');
  assert.equal(monthlyTerCategory('K/3'), 'C');
  assert.throws(() => monthlyTerCategory('TK/4'), /tidak valid/);
});

test('applies the configured monthly TER band to gross income', () => {
  const bands = [
    { maxGross: 5_400_000, ratePercent: 0 },
    { maxGross: 5_650_000, ratePercent: 0.25 },
    { maxGross: null, ratePercent: 0.5 },
  ];
  assert.equal(calculateMonthlyTer(5_400_000, bands), 0);
  assert.equal(calculateMonthlyTer(5_500_000, bands), 13_750);
  assert.equal(calculateMonthlyTer(6_000_000, bands), 30_000);
  assert.throws(() => calculateMonthlyTer(1_000_000, []), /belum tersedia/);
});

test('reconciles annual tax and returns a refund when prior withholding is higher', () => {
  const result = calculateAnnualReconciliation({
    annualGross: 120_000_000,
    annualDeductible: 6_000_000,
    annualPtkp: 54_000_000,
    previousWithheld: 2_000_000,
    brackets: pasal17,
  });
  assert.equal(result.taxableIncome, 60_000_000);
  assert.equal(result.annualTax, 3_000_000);
  assert.equal(result.finalPeriodTax, 1_000_000);

  const refund = calculateAnnualReconciliation({
    annualGross: 80_000_000,
    annualDeductible: 4_000_000,
    annualPtkp: 54_000_000,
    previousWithheld: 2_000_000,
    brackets: pasal17,
  });
  assert.equal(refund.finalPeriodTax, -900_000);
});

test('rounds taxable income down to full thousands and validates bands', () => {
  const result = calculateAnnualReconciliation({
    annualGross: 70_001_999,
    annualDeductible: 0,
    annualPtkp: 54_000_000,
    previousWithheld: 0,
    brackets: pasal17,
  });
  assert.equal(result.taxableIncome, 16_001_000);
  assert.throws(() => calculateAnnualReconciliation({
    annualGross: 1, annualPtkp: 0, previousWithheld: 0,
    brackets: [{ limit: 0, ratePercent: 5 }],
  }), /tidak valid/);
});

// Validate the actual production defaults against PP 58/2023 Appendix A-C.
test('ships complete official PP 58/2023 monthly TER tables A, B, and C', async () => {
  const { OFFICIAL_MONTHLY_TER_BANDS } = await import('../convex/indonesiaTax.ts');
  assert.equal(OFFICIAL_MONTHLY_TER_BANDS.A.length, 44);
  assert.equal(OFFICIAL_MONTHLY_TER_BANDS.B.length, 40);
  assert.equal(OFFICIAL_MONTHLY_TER_BANDS.C.length, 41);
  for (const category of ['A', 'B', 'C']) {
    const rows = OFFICIAL_MONTHLY_TER_BANDS[category];
    assert.equal(rows.at(-1).maxGross, null);
    assert.equal(rows[0].ratePercent, 0);
    for (let i = 1; i < rows.length - 1; i++) {
      assert.ok(rows[i].maxGross > rows[i - 1].maxGross, `${category} band ${i} must increase`);
      assert.ok(rows[i].ratePercent >= rows[i - 1].ratePercent, `${category} rate ${i} must not decrease`);
    }
  }
  assert.equal(calculateMonthlyTer(5_400_000, OFFICIAL_MONTHLY_TER_BANDS.A), 0);
  assert.equal(calculateMonthlyTer(5_400_001, OFFICIAL_MONTHLY_TER_BANDS.A), Math.round(5_400_001 * 0.25 / 100));
  assert.equal(calculateMonthlyTer(6_200_001, OFFICIAL_MONTHLY_TER_BANDS.B), Math.round(6_200_001 * 0.25 / 100));
  assert.equal(calculateMonthlyTer(6_600_001, OFFICIAL_MONTHLY_TER_BANDS.C), Math.round(6_600_001 * 0.25 / 100));
  assert.equal(calculateMonthlyTer(2_000_000_000, OFFICIAL_MONTHLY_TER_BANDS.C), 680_000_000);
});

test('recognizes an employee exit month as the final tax period', async () => {
  const { isFinalTaxPeriod } = await import('../convex/indonesiaTax.ts');
  const jakarta = (date) => new Date(`${date}T00:00:00+07:00`).getTime();
  assert.equal(isFinalTaxPeriod(jakarta('2026-07-31'), jakarta('2026-07-01'), jakarta('2026-07-15')), true);
  assert.equal(isFinalTaxPeriod(jakarta('2026-07-31'), jakarta('2026-07-01'), jakarta('2026-06-30')), false);
  assert.equal(isFinalTaxPeriod(jakarta('2026-12-31'), jakarta('2026-12-01')), true);
  assert.equal(isFinalTaxPeriod(jakarta('2026-06-30'), jakarta('2026-06-01')), false);
});

test('applies the job-expense monthly cap once per calendar month', async () => {
  const { calculateAnnualJobExpense } = await import('../convex/indonesiaTax.ts');
  // The caller aggregates multiple payroll runs in a month before applying this cap.
  assert.equal(calculateAnnualJobExpense([10_000_000], 5, 500_000), 500_000);
  assert.equal(calculateAnnualJobExpense([10_000_000, 10_000_000], 5, 500_000), 1_000_000);
  assert.throws(() => calculateAnnualJobExpense([-1], 5, 500_000), /nonnegatif/);
});

test('calculates non-monthly daily PPh 21 using daily TER and 50% Pasal 17 base', async () => {
  const { calculateDailyNonMonthlyTax } = await import('../convex/indonesiaTax.ts');
  assert.equal(calculateDailyNonMonthlyTax(450_000, pasal17), 0);
  assert.equal(calculateDailyNonMonthlyTax(450_001, pasal17), 2_250);
  assert.equal(calculateDailyNonMonthlyTax(2_500_000, pasal17), 12_500);
  assert.equal(calculateDailyNonMonthlyTax(3_000_000, pasal17), 75_000);
  assert.equal(calculateDailyNonMonthlyTax(200_000_000, pasal17), 9_000_000);
  assert.throws(() => calculateDailyNonMonthlyTax(-1, pasal17), /nonnegatif/);
});


test('builds payroll date ranges from company cut-off settings', async () => {
  const { calculatePayrollPeriodRange } = await import('../src/lib/payroll-period.mjs');
  const jakartaDate = (timestamp) => new Date(timestamp).toISOString();
  const crossMonth = calculatePayrollPeriodRange('2026-12', 26, 25);
  assert.equal(jakartaDate(crossMonth.startDate), '2026-11-25T17:00:00.000Z');
  assert.equal(jakartaDate(crossMonth.endDate), '2026-12-25T16:59:59.999Z');
  const calendarMonth = calculatePayrollPeriodRange('2026-02', 1, 30);
  assert.equal(jakartaDate(calendarMonth.startDate), '2026-01-31T17:00:00.000Z');
  assert.equal(jakartaDate(calendarMonth.endDate), '2026-02-28T16:59:59.999Z');
  assert.throws(() => calculatePayrollPeriodRange('2026-13', 1, 31), /YYYY-MM/);
});

test('validates rupiah, timestamps, and calendar dates at server boundaries', async () => {
  const { assertRupiah, assertTimestamp, assertDateKey } = await import('../convex/validation.ts');
  assertRupiah(1_000, 'Nominal');
  assert.throws(() => assertRupiah(1.5, 'Nominal'), /rupiah bulat/);
  assert.throws(() => assertRupiah(-1, 'Nominal'), /nonnegatif/);
  assertTimestamp(Date.now(), 'Tanggal');
  assert.throws(() => assertTimestamp(Number.NaN, 'Tanggal'), /tidak valid/);
  assertDateKey('2026-12-25');
  assert.throws(() => assertDateKey('2026-02-31'), /kalender/);
});
