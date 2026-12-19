/**
 * Logika murni untuk perubahan jadwal per karyawan (tanpa akses database agar mudah diuji).
 * Jadwal efektif = perubahan manual (jika ada) → kalau tidak, kode hasil pola rotasi/hari libur.
 */

/** Kata yang berarti "kembalikan ke jadwal otomatis" saat diisi di sel Excel. */
const CLEAR_WORDS = new Set(["-", "AUTO", "OTOMATIS", "RESET"]);

/**
 * Normalisasi isi sel:
 * - `undefined`  → kosong, tidak ada perubahan
 * - `null`       → hapus perubahan manual (kembali otomatis)
 * - string       → kode absensi huruf besar
 */
export function normalizeCode(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return undefined;
  const s = String(raw).trim().toUpperCase();
  if (!s) return undefined;
  if (CLEAR_WORDS.has(s)) return null;
  return s;
}

export type CellPlan = { action: "set"; code: string } | { action: "delete" } | { action: "none" };

/**
 * Menentukan tindakan untuk satu sel.
 * @param defaultCode kode hasil pola/hari libur (null bila karyawan belum punya bagian/pola)
 * @param existing    kode perubahan manual yang sudah tersimpan
 * @param requested   permintaan: undefined = tidak diubah, null = kembali otomatis, string = kode
 *
 * Perubahan yang sama dengan jadwal otomatis tidak disimpan (dan menghapus perubahan lama),
 * sehingga mengimpor ulang file ekspor tanpa edit tidak membuat data apa pun.
 */
export function planCell(defaultCode: string | null, existing: string | undefined, requested: string | null | undefined): CellPlan {
  if (requested === undefined) return { action: "none" };
  if (requested === null) return existing !== undefined ? { action: "delete" } : { action: "none" };
  if (defaultCode !== null && requested === defaultCode) return existing !== undefined ? { action: "delete" } : { action: "none" };
  if (existing === requested) return { action: "none" };
  return { action: "set", code: requested };
}
