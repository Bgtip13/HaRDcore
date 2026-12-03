export type TerBand = { maxGross: number | null; ratePercent: number };
export type ProgressiveBand = { limit: number; ratePercent: number };
export function monthlyTerCategory(taxStatus: string): 'A' | 'B' | 'C';
export function calculateMonthlyTer(gross: number, rows: TerBand[]): number;
export function calculateAnnualReconciliation(input: {
  annualGross: number;
  annualDeductible?: number;
  annualPtkp: number;
  previousWithheld: number;
  brackets: ProgressiveBand[];
}): { taxableIncome: number; annualTax: number; previousWithheld: number; finalPeriodTax: number };

export function calculateDailyNonMonthlyTax(grossPerDay: number, brackets: { limit: number; ratePercent: number }[]): number;
