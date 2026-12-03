export function assertRupiah(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} harus berupa rupiah bulat nonnegatif`);
}

export function assertTimestamp(value: number, label: string) {
  if (!Number.isSafeInteger(value) || !Number.isFinite(new Date(value).getTime())) throw new Error(`${label} tidak valid`);
}

export function assertDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Tanggal harus menggunakan format YYYY-MM-DD");
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error("Tanggal kalender tidak valid");
}
