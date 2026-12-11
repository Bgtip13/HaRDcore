// Mesin cuti & lembur HaRDcore — murni (tanpa database), dipakai Convex, halaman Next.js, dan unit test.
// Aturan diturunkan dari permintaan HRD (modul Absensi & Lembur).

import type { ShiftPattern } from "./shiftEngine";

// ---------- Usia ----------

/** Usia penuh (tahun) pada tanggal acuan. Tanggal berbentuk "YYYY-MM-DD". */
export function ageOn(birthDateKey: string, onDateKey: string): number {
  const [by, bm, bd] = birthDateKey.split("-").map(Number);
  const [y, m, d] = onDateKey.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age;
}

export const MENSTRUAL_AGE_LIMIT = 50;
export const MENSTRUAL_QUOTA_PER_MONTH = 2;

export type LeaveSubject = { gender?: "L" | "P"; birthDateKey?: string; grade?: number };

/** Berhak cuti haid: perempuan dan usia di bawah 50 tahun. Tanpa tanggal lahir → tidak berhak (HRD wajib melengkapi). */
export function eligibleForMenstrualLeave(e: LeaveSubject, onDateKey: string): boolean {
  if (e.gender !== "P" || !e.birthDateKey) return false;
  return ageOn(e.birthDateKey, onDateKey) < MENSTRUAL_AGE_LIMIT;
}

/** Sisa jatah cuti haid bulan itu (maks 2 per bulan). */
export function menstrualRemaining(usedThisMonth: number): number {
  return Math.max(0, MENSTRUAL_QUOTA_PER_MONTH - usedThisMonth);
}

// ---------- Libur diumumkan (grade 80, usia < 50 th) ----------

export const ANNOUNCED_OFF_GRADE = 80;

/** Kode hasil kompensasi: CH (cuti haid) → N (cuti tahun) → V (digaji 20%). */
export type CompensationCode = "CH" | "N" | "V";

/**
 * Libur yang diumumkan perusahaan (karyawan diliburkan). Untuk grade 80 usia < 50 th:
 * dipotongkan dulu dari jatah cuti haid bulan itu, lalu cuti tahun, baru digaji 20%.
 * Karyawan di luar kriteria ini → undefined (aturan biasa, bukan ranah mesin ini).
 * Cuti haid hanya dipakai bila karyawan perempuan (kode CH khusus perempuan).
 */
export function compensateAnnouncedOff(
  e: LeaveSubject,
  onDateKey: string,
  state: { menstrualUsedThisMonth: number; annualBalance: number },
): CompensationCode | undefined {
  if (e.grade !== ANNOUNCED_OFF_GRADE || !e.birthDateKey) return undefined;
  if (ageOn(e.birthDateKey, onDateKey) >= MENSTRUAL_AGE_LIMIT) return undefined;
  if (eligibleForMenstrualLeave(e, onDateKey) && menstrualRemaining(state.menstrualUsedThisMonth) > 0) return "CH";
  if (state.annualBalance >= 1) return "N";
  return "V";
}

// ---------- Cuti tahunan ----------

/** Kode yang dihitung sebagai hari kerja: masuk, cuti tahun, cuti resmi, cuti haid, sakit resmi, diliburkan (V). */
export const COUNTED_AS_WORK_CODES = ["N", "R", "CH", "O", "V"] as const;

/**
 * Ambang hari kerja per bulan untuk mendapat 1 hari cuti tahun, per pola sif.
 * 4 grup 4 sif (4G3S): lebih dari 21 hari. Lainnya: lebih dari 23 hari.
 * Nilai awal; HRD dapat menggantinya lewat pengaturan (perolehan tiap sif berbeda).
 */
export const DEFAULT_ANNUAL_LEAVE_THRESHOLD: Record<ShiftPattern, number> = { "4G3S": 21, "3G3S": 23, "2G2S": 23, DAY: 23 };

export function monthEarnsLeave(workDays: number, pattern: ShiftPattern, thresholds: Record<ShiftPattern, number> = DEFAULT_ANNUAL_LEAVE_THRESHOLD): boolean {
  return workDays > thresholds[pattern];
}

/** Hitung hari kerja dari daftar kode absensi satu bulan (kode kerja + kode yang dihitung kerja). */
export function countWorkDays(codes: string[], workCodes: Set<string>): number {
  const counted = new Set<string>(COUNTED_AS_WORK_CODES);
  return codes.filter((c) => workCodes.has(c) || counted.has(c)).length;
}

/** Cuti tahun yang diperoleh dalam satu semester (enam bulan): 1 hari untuk tiap bulan yang melewati ambang. */
export function semesterLeaveEarned(monthlyWorkDays: number[], pattern: ShiftPattern, thresholds?: Record<ShiftPattern, number>): number {
  return monthlyWorkDays.filter((d) => monthEarnsLeave(d, pattern, thresholds)).length;
}

/** Bulan awal & akhir semester dari kunci bulan "YYYY-MM": S1 = Jan–Jun, S2 = Jul–Des. */
export function semesterMonths(year: number, half: 1 | 2): string[] {
  const start = half === 1 ? 1 : 7;
  return Array.from({ length: 6 }, (_, i) => `${year}-${String(start + i).padStart(2, "0")}`);
}

// ---------- Lembur (PP 35/2021, Pasal 31) ----------

export type OvertimeDayType = "workday" | "restday" | "holiday";
export type WorkWeek = 5 | 6;

/** Upah sejam = 1/173 upah sebulan (PP 35/2021 Pasal 31 ayat 1; Kepmenaker 102/2004 tetap memakai 173). */
export function hourlyWage(monthlyWage: number): number {
  return monthlyWage / 173;
}

/**
 * Pengali upah lembur per jam ke-n (n mulai dari 1).
 * Hari kerja: jam 1 = 1,5×; jam berikutnya = 2×.
 * Hari istirahat/libur resmi, 6 hari kerja/minggu: 7 jam pertama 2×, jam ke-8 3×, jam ke-9 dst 4×.
 * Hari istirahat/libur resmi, 5 hari kerja/minggu: 8 jam pertama 2×, jam ke-9 3×, jam ke-10 dst 4×.
 * Hari libur pendek (mis. 5 hari kerja dan jam kerja 5 jam) tidak ditangani; HRD memeriksa manual.
 */
export function overtimeMultiplier(hourIndex: number, dayType: OvertimeDayType, workWeek: WorkWeek = 6): number {
  if (dayType === "workday") return hourIndex === 1 ? 1.5 : 2;
  const base = workWeek === 6 ? 7 : 8;
  if (hourIndex <= base) return 2;
  if (hourIndex === base + 1) return 3;
  return 4;
}

/** Jumlah "jam setara" (jam × pengali) untuk total jam lembur; jam pecahan dihitung proporsional. */
export function overtimeWeightedHours(hours: number, dayType: OvertimeDayType, workWeek: WorkWeek = 6): number {
  let remaining = hours, total = 0, i = 1;
  while (remaining > 0) {
    const slice = Math.min(1, remaining);
    total += slice * overtimeMultiplier(i, dayType, workWeek);
    remaining -= slice; i++;
  }
  return Math.round(total * 1000) / 1000;
}

/** Upah lembur dalam rupiah bulat. */
export function overtimePay(hours: number, dayType: OvertimeDayType, monthlyWage: number, workWeek: WorkWeek = 6): number {
  return Math.round(overtimeWeightedHours(hours, dayType, workWeek) * hourlyWage(monthlyWage));
}

export type OvertimeKind = "routine" | "emergency";
export const OVERTIME_KIND_LABEL: Record<OvertimeKind, string> = { routine: "Rutin", emergency: "Emergency" };
