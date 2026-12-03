export function calculatePayrollPeriodRange(month, cutoffStart = 1, cutoffEnd) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Bulan periode harus YYYY-MM');
  if (!Number.isInteger(cutoffStart) || cutoffStart < 1 || cutoffStart > 31) throw new Error('Cut-off mulai tidak valid');
  const [year, monthNumber] = month.split('-').map(Number);
  const resolvedCutoffEnd = cutoffEnd ?? new Date(year, monthNumber, 0).getDate();
  if (!Number.isInteger(resolvedCutoffEnd) || resolvedCutoffEnd < 1 || resolvedCutoffEnd > 31) throw new Error('Cut-off akhir tidak valid');
  const startMonthIndex = year * 12 + monthNumber - 1 - (cutoffStart > resolvedCutoffEnd ? 1 : 0);
  const startYear = Math.floor(startMonthIndex / 12);
  const startMonth = startMonthIndex % 12 + 1;
  const startDay = Math.min(cutoffStart, new Date(startYear, startMonth, 0).getDate());
  const endDay = Math.min(resolvedCutoffEnd, new Date(year, monthNumber, 0).getDate());
  const startDate = new Date(`${startYear}-${String(startMonth).padStart(2, '0')}-${String(startDay).padStart(2, '0')}T00:00:00.000+07:00`);
  const endDate = new Date(`${year}-${String(monthNumber).padStart(2, '0')}-${String(endDay).padStart(2, '0')}T23:59:59.999+07:00`);
  return { startDate: startDate.getTime(), endDate: endDate.getTime() };
}
