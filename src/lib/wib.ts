/**
 * Tanggal bisnis aplikasi ini mengikuti WIB (UTC+7). Seluruh konversi tanggal <-> timestamp di sisi klien
 * lewat berkas ini agar zona waktu hanya didefinisikan di satu tempat (kelak bisa dijadikan pengaturan per perusahaan).
 *
 * Mengapa penting: tanggal disimpan sebagai tengah malam WIB (= 17:00 UTC hari sebelumnya). Memakai
 * `toISOString().slice(0, 10)` pada timestamp itu menghasilkan tanggal SEHARI SEBELUMNYA, dan pada pukul
 * 00:00–06:59 WIB "hari ini" versi UTC masih kemarin.
 */
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** "YYYY-MM-DD" menurut WIB untuk sebuah timestamp (default: sekarang). */
export const wibDateKey = (ms: number = Date.now()): string => new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);

/** "YYYY-MM" menurut WIB. */
export const wibMonthKey = (ms: number = Date.now()): string => wibDateKey(ms).slice(0, 7);

/** Timestamp awal hari (00:00:00.000 WIB) untuk "YYYY-MM-DD". */
export const wibStartOfDay = (dateKey: string): number => Date.parse(`${dateKey}T00:00:00.000+07:00`);

/** Timestamp akhir hari (23:59:59.999 WIB) untuk "YYYY-MM-DD". */
export const wibEndOfDay = (dateKey: string): number => Date.parse(`${dateKey}T23:59:59.999+07:00`);
