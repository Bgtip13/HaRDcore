export type TerBand = { maxGross: number | null; ratePercent: number };
export type ProgressiveBand = { limit: number; ratePercent: number };

// Official monthly TER bands from PP 58/2023, Appendix A-C.
// maxGross is the inclusive upper bound; null is the final open-ended band.
const bands = (limits: (number | null)[], rates: number[]): TerBand[] => {
  if (limits.length !== rates.length) throw new Error("Data TER resmi tidak konsisten");
  return limits.map((maxGross, index) => ({ maxGross, ratePercent: rates[index] }));
};

export const OFFICIAL_MONTHLY_TER_BANDS = {
  A: bands([5_400_000,5_650_000,5_950_000,6_300_000,6_750_000,7_500_000,8_550_000,9_650_000,10_050_000,10_350_000,10_700_000,11_050_000,11_600_000,12_500_000,13_750_000,15_100_000,16_950_000,19_750_000,24_150_000,26_450_000,28_000_000,30_050_000,32_400_000,35_400_000,39_100_000,43_850_000,47_800_000,51_400_000,56_300_000,62_200_000,68_600_000,77_500_000,89_000_000,103_000_000,125_000_000,157_000_000,206_000_000,337_000_000,454_000_000,550_000_000,695_000_000,910_000_000,1_400_000_000,null], [0,.25,.5,.75,1,1.25,1.5,1.75,2,2.25,2.5,3,3.5,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34]),
  B: bands([6_200_000,6_500_000,6_850_000,7_300_000,9_200_000,10_750_000,11_250_000,11_600_000,12_600_000,13_600_000,14_950_000,16_400_000,18_450_000,21_850_000,26_000_000,27_700_000,29_350_000,31_450_000,33_950_000,37_100_000,41_100_000,45_800_000,49_500_000,53_800_000,58_500_000,64_000_000,71_000_000,80_000_000,93_000_000,109_000_000,129_000_000,163_000_000,211_000_000,374_000_000,459_000_000,555_000_000,704_000_000,957_000_000,1_405_000_000,null], [0,.25,.5,.75,1,1.5,2,2.5,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34]),
  C: bands([6_600_000,6_950_000,7_350_000,7_800_000,8_850_000,9_800_000,10_950_000,11_200_000,12_050_000,12_950_000,14_150_000,15_550_000,17_050_000,19_500_000,22_700_000,26_600_000,28_100_000,30_100_000,32_600_000,35_400_000,38_900_000,43_000_000,47_400_000,51_200_000,55_800_000,60_400_000,66_700_000,74_500_000,83_200_000,95_600_000,110_000_000,134_000_000,169_000_000,221_000_000,390_000_000,463_000_000,561_000_000,709_000_000,965_000_000,1_419_000_000,null], [0,.25,.5,.75,1,1.25,1.5,1.75,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34]),
} satisfies Record<"A" | "B" | "C", TerBand[]>;

export function monthlyTerCategory(taxStatus: string): "A" | "B" | "C" {
  const match = /^(TK|K)\/([0-3])$/.exec(taxStatus);
  if (!match) throw new Error("Status PTKP tidak valid");
  const [, marital, rawDependents] = match;
  const dependents = Number(rawDependents);
  if (marital === "TK") return dependents <= 1 ? "A" : "B";
  return dependents === 0 ? "A" : dependents <= 2 ? "B" : "C";
}

export function calculateMonthlyTer(gross: number, rows: TerBand[]): number {
  assertRupiah(gross, "Penghasilan bruto");
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Tabel TER belum tersedia");
  for (const [index, row] of rows.entries()) {
    if (!Number.isFinite(row.ratePercent) || row.ratePercent < 0 || row.ratePercent > 100) throw new Error("Tarif TER tidak valid");
    if (row.maxGross !== null && (!Number.isSafeInteger(row.maxGross) || row.maxGross <= 0 || (index > 0 && row.maxGross <= (rows[index - 1].maxGross ?? 0)))) throw new Error("Batas penghasilan TER harus naik berurutan");
    if (row.maxGross === null && index !== rows.length - 1) throw new Error("Batas TER terbuka hanya boleh berada di baris terakhir");
    if (row.maxGross === null || gross <= row.maxGross) return Math.round(gross * row.ratePercent / 100);
  }
  throw new Error("Tabel TER tidak mencakup penghasilan bruto");
}

export function calculateAnnualReconciliation(input: {
  annualGross: number; annualDeductible?: number; annualPtkp: number;
  previousWithheld: number; brackets: ProgressiveBand[];
}) {
  const { annualGross, annualDeductible = 0, annualPtkp, previousWithheld, brackets } = input;
  for (const [name, value] of Object.entries({ annualGross, annualDeductible, annualPtkp, previousWithheld })) assertRupiah(value, name);
  if (!brackets.length) throw new Error("Lapisan tarif Pasal 17 belum tersedia");
  const taxableIncome = Math.max(0, Math.floor(Math.max(0, annualGross - annualDeductible - annualPtkp) / 1000) * 1000);
  const sorted = [...brackets].sort((a, b) => a.limit - b.limit);
  let lower = 0, remaining = taxableIncome, annualTax = 0;
  for (const band of sorted) {
    if (!Number.isSafeInteger(band.limit) || band.limit <= lower || !Number.isFinite(band.ratePercent) || band.ratePercent < 0 || band.ratePercent > 100) throw new Error("Lapisan tarif Pasal 17 tidak valid");
    const portion = Math.max(0, Math.min(remaining, band.limit - lower));
    annualTax += portion * band.ratePercent / 100;
    remaining -= portion;
    lower = band.limit;
    if (remaining === 0) break;
  }
  if (remaining > 0) annualTax += remaining * sorted[sorted.length - 1].ratePercent / 100;
  const roundedAnnualTax = Math.round(annualTax);
  return { taxableIncome, annualTax: roundedAnnualTax, previousWithheld, finalPeriodTax: roundedAnnualTax - previousWithheld };
}

function assertRupiah(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} harus berupa rupiah bulat nonnegatif`);
}


export function isFinalTaxPeriod(endDate: number, startDate: number, exitDate?: number): boolean {
  const periodEnd = new Date(endDate + 7 * 60 * 60 * 1000);
  if (periodEnd.getUTCMonth() === 11) return true;
  return exitDate !== undefined && exitDate >= startDate && exitDate <= endDate;
}

export function calculateAnnualJobExpense(
  monthlyGross: number[],
  percent: number,
  monthlyCap: number,
): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error("Persentase biaya jabatan tidak valid");
  assertRupiah(monthlyCap, "Batas biaya jabatan bulanan");
  return monthlyGross.reduce((total, gross) => {
    assertRupiah(gross, "Penghasilan bruto bulanan");
    return total + Math.min(Math.round(gross * percent / 100), monthlyCap);
  }, 0);
}


// PMK 168/2023: non-monthly non-permanent workers use daily TER up to
// Rp2.5m/day; above that, Pasal 17 rates apply to 50% of daily gross.
export function calculateDailyNonMonthlyTax(grossPerDay: number, brackets: ProgressiveBand[]): number {
  assertRupiah(grossPerDay, "Penghasilan bruto harian");
  if (grossPerDay <= 450_000) return 0;
  if (grossPerDay <= 2_500_000) return Math.round(grossPerDay * 0.005);
  if (!brackets.length) throw new Error("Lapisan tarif Pasal 17 belum tersedia");

  const taxableBase = grossPerDay * 0.5;
  const sorted = [...brackets].sort((a, b) => a.limit - b.limit);
  let lower = 0, remaining = taxableBase, tax = 0;
  for (const band of sorted) {
    if (!Number.isSafeInteger(band.limit) || band.limit <= lower || !Number.isFinite(band.ratePercent) || band.ratePercent < 0 || band.ratePercent > 100) throw new Error("Lapisan tarif Pasal 17 tidak valid");
    const portion = Math.max(0, Math.min(remaining, band.limit - lower));
    tax += portion * band.ratePercent / 100;
    remaining -= portion;
    lower = band.limit;
    if (remaining === 0) break;
  }
  if (remaining > 0) tax += remaining * sorted[sorted.length - 1].ratePercent / 100;
  return Math.round(tax);
}
