export type TaxBracket = { limit: number; ratePercent: number };
export function calculateProgressiveMonthlyTax(input: {
  monthlyGross: number; taxStatus: string; jobExpensePercent: number; jobExpenseCapMonthly: number;
  ptkpSelfYearly: number; ptkpMarriedAdditionalYearly: number; ptkpDependentYearly: number;
  maxDependents: number; brackets: TaxBracket[];
}) {
  const jobExpense = Math.min(Math.round(input.monthlyGross * input.jobExpensePercent / 100), input.jobExpenseCapMonthly);
  const [, dependentRaw] = input.taxStatus.split("/");
  const isMarried = input.taxStatus.startsWith("K/");
  const dependents = Math.min(Number(dependentRaw) || 0, input.maxDependents);
  const ptkp = input.ptkpSelfYearly + (isMarried ? input.ptkpMarriedAdditionalYearly : 0) + dependents * input.ptkpDependentYearly;
  const annualTaxable = Math.max(0, Math.floor((Math.max(0, input.monthlyGross - jobExpense) * 12 - ptkp) / 1000) * 1000);
  const brackets = [...input.brackets].sort((a,b)=>a.limit-b.limit);
  let remaining = annualTaxable, lower = 0, annualTax = 0;
  for (const bracket of brackets) {
    const slice = Math.max(0, Math.min(remaining, bracket.limit - lower));
    annualTax += slice * bracket.ratePercent / 100;
    remaining -= slice; lower = bracket.limit;
    if (remaining <= 0) break;
  }
  if (remaining > 0 && brackets.length) annualTax += remaining * brackets[brackets.length-1].ratePercent / 100;
  return { jobExpense, ptkp, annualTaxable, annualTax: Math.round(annualTax), monthlyTax: Math.round(annualTax / 12) };
}

export function calculateAttendanceDeduction(counts: { alpha:number; sickWithoutNote:number; permission:number }, rules: { alpha:number; sickWithoutNote:number; permission:number }) {
  return counts.alpha * rules.alpha + counts.sickWithoutNote * rules.sickWithoutNote + counts.permission * rules.permission;
}
