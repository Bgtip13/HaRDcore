// Mesin jadwal sif HaRDcore — murni (tanpa database), dipakai Convex, halaman Next.js, dan unit test.
// Pola diturunkan dari jadwal kerja cetak Okt–Des 2026 (2 Grup 2 Sif, 3 Grup 3 Sif, 4 Grup 3 Sif).

export type ShiftPattern = "4G3S" | "3G3S" | "2G2S" | "DAY";
export type ShiftGroup = "A" | "B" | "C" | "D";
/** P = pagi, S = siang, M = malam, D = day shift, L = libur sif. */
export type ShiftSlot = "P" | "S" | "M" | "D" | "L";

export const PATTERNS: Record<ShiftPattern, { label: string; groups: ShiftGroup[]; slots: ShiftSlot[]; note: string }> = {
  "4G3S": { label: "4 Grup 3 Sif", groups: ["A", "B", "C", "D"], slots: ["P", "S", "M", "L"], note: "Siklus 12 hari: 3 siang, libur, 3 pagi, libur, 3 malam, libur. Jalan terus termasuk Minggu." },
  "3G3S": { label: "3 Grup 3 Sif", groups: ["A", "B", "C"], slots: ["P", "S", "M"], note: "Rotasi mingguan (ganti Senin): pagi → malam → siang." },
  "2G2S": { label: "2 Grup 2 Sif", groups: ["A", "B"], slots: ["P", "S"], note: "Rotasi mingguan (ganti Senin): A dan B tukar pagi/siang." },
  DAY: { label: "Day Shift", groups: [], slots: ["D", "L"], note: "Jam tetap, Senin–Sabtu masuk, Minggu libur." },
};

export const SLOT_LABEL: Record<ShiftSlot, string> = { P: "Pagi", S: "Siang", M: "Malam", D: "Day", L: "Libur" };
export const SLOT_HOURS: Partial<Record<ShiftSlot, string>> = { P: "06:00–14:00", S: "14:00–22:00", M: "22:00–06:00" };

/** Kode absensi otomatis untuk tiap slot jadwal, sesuai papan kode. */
export const SLOT_CODE: Record<ShiftPattern, Partial<Record<ShiftSlot, string>>> = {
  "4G3S": { P: "F", S: "E", M: "M", L: "X" },
  "3G3S": { P: "A", S: "B", M: "C", L: "X" },
  "2G2S": { P: "A", S: "B", L: "X" },
  // ASUMSI: kode "P" untuk masuk day shift (kolom P di rekap DES 26). Ubah di sini bila berbeda.
  DAY: { D: "P", L: "X" },
};

// Titik acuan rotasi (dibaca dari jadwal cetak). Geser di sini bila perusahaan mereset rotasi.
const ANCHOR_4G3S = "2026-10-01"; // posisi siklus tiap grup pada tanggal ini:
const OFFSET_4G3S: Record<string, number> = { A: 0, B: 9, C: 6, D: 3 };
const CYCLE_4G3S: ShiftSlot[] = ["S", "S", "S", "L", "P", "P", "P", "L", "M", "M", "M", "L"];
const ANCHOR_WEEK = "2026-09-28"; // Senin; minggu ini: 3G3S A pagi/B siang/C malam, 2G2S B pagi/A siang
const ORDER_3G3S: ShiftSlot[] = ["P", "M", "S"];
const OFFSET_3G3S: Record<string, number> = { A: 0, B: 2, C: 1 };

const DAY_MS = 86_400_000;
function dayIndex(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}
const mod = (n: number, m: number) => ((n % m) + m) % m;
export function weekday(dateKey: string) { return new Date(dayIndex(dateKey) * DAY_MS).getUTCDay(); } // 0 = Minggu

/** Slot jadwal untuk satu grup pada satu tanggal. */
export function slotFor(pattern: ShiftPattern, group: string | undefined, dateKey: string): ShiftSlot {
  if (pattern === "DAY") return weekday(dateKey) === 0 ? "L" : "D";
  if (!group) throw new Error(`Pola ${pattern} membutuhkan grup`);
  if (pattern === "4G3S") {
    const offset = OFFSET_4G3S[group];
    if (offset === undefined) throw new Error(`Grup ${group} tidak ada di pola 4G3S`);
    return CYCLE_4G3S[mod(dayIndex(dateKey) - dayIndex(ANCHOR_4G3S) + offset, 12)];
  }
  const week = Math.floor((dayIndex(dateKey) - dayIndex(ANCHOR_WEEK)) / 7);
  if (pattern === "3G3S") {
    const offset = OFFSET_3G3S[group];
    if (offset === undefined) throw new Error(`Grup ${group} tidak ada di pola 3G3S`);
    return ORDER_3G3S[mod(week + offset, 3)];
  }
  if (group !== "A" && group !== "B") throw new Error(`Grup ${group} tidak ada di pola 2G2S`);
  const aIsSiang = mod(week, 2) === 0;
  return (group === "A") === aIsSiang ? "S" : "P";
}

/** Grup yang mengisi tiap slot pada satu tanggal (bentuk seperti jadwal cetak). */
export function rosterFor(pattern: ShiftPattern, dateKey: string): Partial<Record<ShiftSlot, ShiftGroup[]>> {
  const out: Partial<Record<ShiftSlot, ShiftGroup[]>> = {};
  for (const g of PATTERNS[pattern].groups) (out[slotFor(pattern, g, dateKey)] ??= []).push(g);
  return out;
}

export type HolidayLike = { dateKey: string; attendanceCode?: string; isWorkingDayOverride?: boolean };

/** Kode libur untuk tanggal libur: kode khusus dari kalender, S bila libur nasional jatuh hari Sabtu, selain itu Z. */
export function holidayCode(h: HolidayLike) {
  if (h.attendanceCode) return h.attendanceCode;
  return weekday(h.dateKey) === 6 ? "S" : "Z";
}

/** Kode absensi terjadwal (sebelum pengecualian HRD) untuk satu karyawan/bagian. */
export function scheduledCode(pattern: ShiftPattern, group: string | undefined, dateKey: string, holiday?: HolidayLike) {
  if (holiday && holiday.isWorkingDayOverride !== true) return holidayCode(holiday);
  const slot = slotFor(pattern, group, dateKey);
  return SLOT_CODE[pattern][slot] ?? slot;
}

export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

// ---------- Deteksi pola dari nama bagian ----------

export type DetectedDepartment = { pattern: ShiftPattern; group?: ShiftGroup; plant: string; baseName: string };

function splitName(name: string) {
  const clean = name.replace(/\s+/g, " ").trim().toUpperCase();
  if (/(^| )DAY$/.test(clean)) return { base: clean.replace(/ ?DAY$/, "").trim(), group: undefined, isDay: true };
  const m = clean.match(/^(.*\S) ([A-D])$/);
  if (m) return { base: m[1].trim(), group: m[2] as ShiftGroup, isDay: false };
  return { base: clean, group: undefined, isDay: true };
}
function plantOf(base: string) {
  if (/\b2ND\b/.test(base)) return "PT 2";
  if (/\b3RD\b/.test(base)) return "PT 3";
  if (/\b1ST\b/.test(base)) return "PT 1";
  if (/DYEING|REWINDING|PACKING|WWT/.test(base)) return "Dyeing & Rewinding";
  return "Umum";
}

/**
 * Tentukan pola tiap bagian sekaligus. Jumlah grup dalam satu "nama dasar" menentukan pola:
 * 4 grup → 4G3S, 3 grup → 3G3S, 2 grup → 2G2S. Nama berakhiran DAY / tanpa grup → day shift.
 */
export function detectDepartments(names: string[]): Map<string, DetectedDepartment> {
  const parts = names.map((n) => ({ name: n, ...splitName(n) }));
  const groupsByBase = new Map<string, Set<string>>();
  for (const p of parts) if (p.group) (groupsByBase.get(p.base) ?? groupsByBase.set(p.base, new Set()).get(p.base)!).add(p.group);
  const out = new Map<string, DetectedDepartment>();
  for (const p of parts) {
    const plant = plantOf(p.base);
    if (!p.group) { out.set(p.name, { pattern: "DAY", plant, baseName: p.base }); continue; }
    const groups = groupsByBase.get(p.base)!;
    const maxGroup = Math.max(groups.size, "ABCD".indexOf(p.group) + 1);
    let pattern: ShiftPattern = maxGroup >= 4 ? "4G3S" : maxGroup === 3 ? "3G3S" : "2G2S";
    if (groups.size === 1) pattern = plant === "PT 2" ? "4G3S" : plant === "PT 3" ? "3G3S" : pattern;
    out.set(p.name, { pattern, group: p.group, plant, baseName: p.base });
  }
  return out;
}

// ---------- Katalog kode absensi bawaan (papan kode) ----------

export type CodeCategory = "work" | "off" | "holiday" | "leave" | "sick" | "permission" | "absent" | "note" | "special";
export type LegacyStatus = "present" | "alpha" | "sick" | "permission" | "holiday" | "leave";
export type DeductionRule = "none" | "alpha" | "sickWithoutNote" | "permission";
export type DefaultCode = { code: string; name: string; category: CodeCategory; deduction: DeductionRule; deductsLeave: boolean; femaleOnly: boolean; pattern?: ShiftPattern; needsConfirmation?: boolean };

export const CATEGORY_STATUS: Record<CodeCategory, LegacyStatus | null> = {
  work: "present", off: "holiday", holiday: "holiday", leave: "leave", sick: "sick",
  permission: "permission", absent: "alpha", special: "holiday", note: null,
};
export const CATEGORY_LABEL: Record<CodeCategory, string> = {
  work: "Masuk kerja", off: "Libur sif", holiday: "Libur", leave: "Cuti", sick: "Sakit",
  permission: "Izin", absent: "Mangkir", note: "Catatan jam (bukan status harian)", special: "Khusus",
};

export const DEFAULT_CODES: DefaultCode[] = [
  { code: "F", name: "Pagi (4 grup 3 sif)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false, pattern: "4G3S" },
  { code: "E", name: "Siang (4 grup 3 sif)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false, pattern: "4G3S" },
  { code: "M", name: "Malam (4 grup 3 sif)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false, pattern: "4G3S" },
  { code: "A", name: "Pagi (3G3S / 2G2S)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "B", name: "Siang (3G3S / 2G2S)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "C", name: "Malam (3 grup 3 sif)", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false, pattern: "3G3S" },
  { code: "P", name: "Masuk day shift", category: "work", deduction: "none", deductsLeave: false, femaleOnly: false, pattern: "DAY", needsConfirmation: true },
  { code: "X", name: "Libur sif", category: "off", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "G", name: "Libur cuti bersama", category: "leave", deduction: "none", deductsLeave: true, femaleOnly: false },
  { code: "V", name: "20%", category: "special", deduction: "none", deductsLeave: false, femaleOnly: false, needsConfirmation: true },
  { code: "S", name: "Libur nasional di hari Sabtu", category: "holiday", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "Z", name: "Libur nasional", category: "holiday", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "J", name: "Libur HUT perusahaan", category: "holiday", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "CH", name: "Cuti haid", category: "leave", deduction: "none", deductsLeave: false, femaleOnly: true },
  { code: "R", name: "Cuti resmi", category: "leave", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "O", name: "Sakit resmi (surat dokter)", category: "sick", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "I", name: "Izin", category: "permission", deduction: "permission", deductsLeave: false, femaleOnly: false },
  { code: "T", name: "Mangkir", category: "absent", deduction: "alpha", deductsLeave: false, femaleOnly: false },
  { code: "N", name: "Cuti tahunan", category: "leave", deduction: "none", deductsLeave: true, femaleOnly: false },
  { code: "D", name: "Cuti DTP", category: "leave", deduction: "none", deductsLeave: false, femaleOnly: false, needsConfirmation: true },
  { code: "H", name: "Cuti hamil", category: "leave", deduction: "none", deductsLeave: false, femaleOnly: true },
  { code: "W", name: "Pulang awal", category: "note", deduction: "none", deductsLeave: false, femaleOnly: false },
  { code: "Y", name: "Datang terlambat", category: "note", deduction: "none", deductsLeave: false, femaleOnly: false },
];

/** Aturan perusahaan di Excel: digit ke-3 NRP "0" = laki-laki, selain itu perempuan. */
export function genderFromNrp(nrp: string): "L" | "P" | undefined {
  const ch = nrp.trim()[2];
  if (!ch) return undefined;
  return ch === "0" ? "L" : "P";
}
