import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAttendanceDeduction, calculateProgressiveMonthlyTax } from '../src/lib/payroll.ts';
import { calculatePayrollPeriodRange } from '../src/lib/payroll-period.mjs';

const pasal17 = [
  { limit: 60_000_000, ratePercent: 5 },
  { limit: 250_000_000, ratePercent: 15 },
  { limit: 500_000_000, ratePercent: 25 },
  { limit: 5_000_000_000, ratePercent: 30 },
  { limit: 1_000_000_000_000, ratePercent: 35 },
];
const rules = { jobExpensePercent: 5, jobExpenseCapMonthly: 500_000, ptkpSelfYearly: 54_000_000, ptkpMarriedAdditionalYearly: 4_500_000, ptkpDependentYearly: 4_500_000, maxDependents: 3, brackets: pasal17 };
const tax = (monthlyGross, taxStatus = 'TK/0', over = {}) => calculateProgressiveMonthlyTax({ ...rules, monthlyGross, taxStatus, ...over });
const wib = (iso) => new Date(`${iso}+07:00`).getTime();

test('PPh 21 progresif: penghasilan di bawah PTKP tidak kena pajak', () => {
  const r = tax(3_000_000);
  assert.equal(r.jobExpense, 150_000);
  assert.equal(r.annualTaxable, 0);
  assert.equal(r.monthlyTax, 0);
});

test('PPh 21 progresif: biaya jabatan dibatasi plafon dan PKP tepat di batas lapisan pertama', () => {
  const r = tax(10_000_000);
  assert.equal(r.jobExpense, 500_000);
  assert.equal(r.ptkp, 54_000_000);
  assert.equal(r.annualTaxable, 60_000_000);
  assert.equal(r.annualTax, 3_000_000);
  assert.equal(r.monthlyTax, 250_000);
});

test('PPh 21 progresif: PKP dibulatkan ke bawah per seribu rupiah', () => {
  const r = tax(10_000_123);
  assert.equal(r.annualTaxable, 60_001_000);
  // 60jt pertama 5% = 3.000.000; sisa 1.000 masuk lapisan 15% = 150
  assert.equal(r.annualTax, 3_000_150);
  assert.equal(r.monthlyTax, 250_013);
});

test('PPh 21 progresif: status kawin dan tanggungan menambah PTKP', () => {
  const r = tax(10_000_000, 'K/2');
  assert.equal(r.ptkp, 54_000_000 + 4_500_000 + 2 * 4_500_000);
  assert.equal(r.annualTaxable, 46_500_000);
  assert.equal(r.annualTax, 2_325_000);
  assert.equal(r.monthlyTax, 193_750);
});

test('PPh 21 progresif: tanggungan dibatasi maxDependents', () => {
  assert.equal(tax(10_000_000, 'K/5').ptkp, tax(10_000_000, 'K/3').ptkp);
  assert.equal(tax(10_000_000, 'TK/9').ptkp, 54_000_000 + 3 * 4_500_000);
});

test('PPh 21 progresif: melewati beberapa lapisan tarif', () => {
  const r = tax(100_000_000);
  assert.equal(r.annualTaxable, 1_140_000_000);
  // 60jt*5% + 190jt*15% + 250jt*25% + 640jt*30%
  assert.equal(r.annualTax, 3_000_000 + 28_500_000 + 62_500_000 + 192_000_000);
  assert.equal(r.monthlyTax, 23_833_333);
});

test('PPh 21 progresif: urutan lapisan masukan tidak memengaruhi hasil', () => {
  const shuffled = [pasal17[3], pasal17[0], pasal17[4], pasal17[2], pasal17[1]];
  assert.deepEqual(tax(100_000_000, 'TK/0', { brackets: shuffled }), tax(100_000_000));
});

test('PPh 21 progresif: sisa di atas lapisan terakhir memakai tarif lapisan terakhir', () => {
  const r = tax(10_000_000, 'TK/0', { brackets: [{ limit: 60_000_000, ratePercent: 5 }], jobExpensePercent: 0, jobExpenseCapMonthly: 0, ptkpSelfYearly: 0 });
  assert.equal(r.annualTaxable, 120_000_000);
  assert.equal(r.annualTax, 6_000_000);
});

test('potongan absensi: jumlah kejadian dikali nominal per jenis', () => {
  const rule = { alpha: 50_000, sickWithoutNote: 25_000, permission: 10_000 };
  assert.equal(calculateAttendanceDeduction({ alpha: 2, sickWithoutNote: 1, permission: 3 }, rule), 155_000);
  assert.equal(calculateAttendanceDeduction({ alpha: 0, sickWithoutNote: 0, permission: 0 }, rule), 0);
  assert.equal(calculateAttendanceDeduction({ alpha: 3, sickWithoutNote: 2, permission: 1 }, { alpha: 0, sickWithoutNote: 0, permission: 0 }), 0);
});

test('periode payroll: bulan kalender penuh bila cut-off 1 sampai akhir bulan', () => {
  const r = calculatePayrollPeriodRange('2026-12', 1);
  assert.equal(r.startDate, wib('2026-12-01T00:00:00.000'));
  assert.equal(r.endDate, wib('2026-12-31T23:59:59.999'));
});

test('periode payroll: cut-off menyeberang bulan (26 s.d. 25)', () => {
  const r = calculatePayrollPeriodRange('2026-12', 26, 25);
  assert.equal(r.startDate, wib('2026-11-26T00:00:00.000'));
  assert.equal(r.endDate, wib('2026-12-25T23:59:59.999'));
});

test('periode payroll: awal Januari menyeberang ke Desember tahun sebelumnya', () => {
  const r = calculatePayrollPeriodRange('2027-01', 26, 25);
  assert.equal(r.startDate, wib('2026-12-26T00:00:00.000'));
  assert.equal(r.endDate, wib('2027-01-25T23:59:59.999'));
});

test('periode payroll: tanggal cut-off dipotong ke jumlah hari bulan itu', () => {
  assert.equal(calculatePayrollPeriodRange('2027-02', 1, 30).endDate, wib('2027-02-28T23:59:59.999'));
  assert.equal(calculatePayrollPeriodRange('2028-02', 1, 30).endDate, wib('2028-02-29T23:59:59.999'));
  assert.equal(calculatePayrollPeriodRange('2026-12', 31, 30).startDate, wib('2026-11-30T00:00:00.000'));
});

test('periode payroll: masukan tidak valid ditolak', () => {
  assert.throws(() => calculatePayrollPeriodRange('2026-13', 1), /YYYY-MM/);
  assert.throws(() => calculatePayrollPeriodRange('12-2026', 1), /YYYY-MM/);
  assert.throws(() => calculatePayrollPeriodRange('2026-12', 0), /mulai/);
  assert.throws(() => calculatePayrollPeriodRange('2026-12', 1, 32), /akhir/);
});
