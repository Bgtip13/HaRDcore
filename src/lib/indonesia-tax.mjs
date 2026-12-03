/**
 * Pure Indonesian PPh 21 helpers.
 * Tables are supplied by a versioned tax configuration; this module never
 * guesses or silently updates statutory rates.
 */

export function monthlyTerCategory(taxStatus) {
  const match = /^(TK|K)\/([0-3])$/.exec(taxStatus);
  if (!match) throw new Error('Status PTKP tidak valid');
  const [, marital, rawDependents] = match;
  const dependents = Number(rawDependents);
  if (marital === 'TK') return dependents <= 1 ? 'A' : 'B';
  return dependents === 0 ? 'A' : dependents <= 2 ? 'B' : 'C';
}

/**
 * TER monthly: find the first upper bound that contains gross income.
 * Each row is { maxGross, ratePercent }, sorted ascending. The final row
 * must use maxGross: null to represent an open-ended band.
 */
export function calculateMonthlyTer(gross, rows) {
  assertRupiah(gross, 'Penghasilan bruto');
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Tabel TER belum tersedia');
  let previousMax = 0;
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!Number.isFinite(row.ratePercent) || row.ratePercent < 0 || row.ratePercent > 100) {
      throw new Error('Tarif TER tidak valid');
    }
    if (row.maxGross !== null) {
      if (!Number.isSafeInteger(row.maxGross) || row.maxGross <= previousMax) {
        throw new Error('Batas penghasilan TER harus naik berurutan');
      }
      previousMax = row.maxGross;
    } else if (index !== rows.length - 1) {
      throw new Error('Batas TER terbuka hanya boleh berada di baris terakhir');
    }
    if (row.maxGross === null || gross <= row.maxGross) {
      return Math.round(gross * row.ratePercent / 100);
    }
  }
  throw new Error('Tabel TER tidak mencakup penghasilan bruto');
}

/**
 * Annual PPh 21 reconciliation for a permanent employee's final tax period.
 * annualDeductible is the sum of legally deductible items for the year;
 * callers are responsible for supplying the correct items for the employee.
 * The result may be negative when previous withholding exceeds annual tax.
 */
export function calculateAnnualReconciliation({
  annualGross,
  annualDeductible = 0,
  annualPtkp,
  previousWithheld,
  brackets,
}) {
  for (const [name, value] of Object.entries({ annualGross, annualDeductible, annualPtkp, previousWithheld })) {
    assertRupiah(value, name);
  }
  if (!Array.isArray(brackets) || brackets.length === 0) throw new Error('Lapisan tarif Pasal 17 belum tersedia');
  const taxableIncome = Math.max(0, Math.floor(Math.max(0, annualGross - annualDeductible - annualPtkp) / 1000) * 1000);
  const sorted = [...brackets].sort((a, b) => a.limit - b.limit);
  let lower = 0;
  let remaining = taxableIncome;
  let annualTax = 0;
  for (const bracket of sorted) {
    if (!Number.isSafeInteger(bracket.limit) || bracket.limit <= lower ||
        !Number.isFinite(bracket.ratePercent) || bracket.ratePercent < 0 || bracket.ratePercent > 100) {
      throw new Error('Lapisan tarif Pasal 17 tidak valid');
    }
    const portion = Math.max(0, Math.min(remaining, bracket.limit - lower));
    annualTax += portion * bracket.ratePercent / 100;
    remaining -= portion;
    lower = bracket.limit;
    if (remaining === 0) break;
  }
  if (remaining > 0) annualTax += remaining * sorted[sorted.length - 1].ratePercent / 100;
  const roundedAnnualTax = Math.round(annualTax);
  return {
    taxableIncome,
    annualTax: roundedAnnualTax,
    previousWithheld,
    finalPeriodTax: roundedAnnualTax - previousWithheld,
  };
}

function assertRupiah(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} harus berupa rupiah bulat nonnegatif`);
}
