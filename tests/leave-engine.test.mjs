import test from "node:test";
import assert from "node:assert/strict";
import {
  ageOn, eligibleForMenstrualLeave, menstrualRemaining, compensateAnnouncedOff,
  monthEarnsLeave, countWorkDays, semesterLeaveEarned, semesterMonths,
  overtimeMultiplier, overtimeWeightedHours, overtimePay, hourlyWage,
} from "../convex/leaveEngine.ts";

test("usia dihitung penuh pada tanggal acuan", () => {
  assert.equal(ageOn("1976-12-12", "2026-12-11"), 49);
  assert.equal(ageOn("1976-12-11", "2026-12-11"), 50);
});

test("cuti haid: perempuan < 50 th saja, jatah 2 per bulan", () => {
  assert.equal(eligibleForMenstrualLeave({ gender: "P", birthDateKey: "1990-01-01" }, "2026-12-01"), true);
  assert.equal(eligibleForMenstrualLeave({ gender: "P", birthDateKey: "1970-01-01" }, "2026-12-01"), false);
  assert.equal(eligibleForMenstrualLeave({ gender: "L", birthDateKey: "1990-01-01" }, "2026-12-01"), false);
  assert.equal(eligibleForMenstrualLeave({ gender: "P" }, "2026-12-01"), false);
  assert.equal(menstrualRemaining(0), 2);
  assert.equal(menstrualRemaining(1), 1);
  assert.equal(menstrualRemaining(5), 0);
});

test("libur diumumkan grade 80 < 50 th: CH → N → V (20%)", () => {
  const p = { gender: "P", birthDateKey: "1995-05-05", grade: 80 };
  assert.equal(compensateAnnouncedOff(p, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 5 }), "CH");
  assert.equal(compensateAnnouncedOff(p, "2026-12-10", { menstrualUsedThisMonth: 2, annualBalance: 5 }), "N");
  assert.equal(compensateAnnouncedOff(p, "2026-12-10", { menstrualUsedThisMonth: 2, annualBalance: 0 }), "V");
  const l = { gender: "L", birthDateKey: "1995-05-05", grade: 80 };
  assert.equal(compensateAnnouncedOff(l, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 3 }), "N");
  assert.equal(compensateAnnouncedOff(l, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 0 }), "V");
});

test("libur diumumkan tidak berlaku untuk grade lain atau usia >= 50", () => {
  assert.equal(compensateAnnouncedOff({ gender: "P", birthDateKey: "1995-05-05", grade: 70 }, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 3 }), undefined);
  assert.equal(compensateAnnouncedOff({ gender: "L", birthDateKey: "1970-05-05", grade: 80 }, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 3 }), undefined);
  assert.equal(compensateAnnouncedOff({ gender: "L", grade: 80 }, "2026-12-10", { menstrualUsedThisMonth: 0, annualBalance: 3 }), undefined);
});

test("cuti tahun: ambang 4G3S > 21 hari, pola lain > 23 hari", () => {
  assert.equal(monthEarnsLeave(21, "4G3S"), false);
  assert.equal(monthEarnsLeave(22, "4G3S"), true);
  assert.equal(monthEarnsLeave(23, "3G3S"), false);
  assert.equal(monthEarnsLeave(24, "DAY"), true);
  assert.equal(semesterLeaveEarned([22, 21, 25, 22, 10, 22], "4G3S"), 4);
  assert.equal(semesterLeaveEarned([24, 23, 25, 22, 10, 26], "2G2S"), 3);
});

test("hari kerja menghitung kode kerja + N R CH O V, bukan libur/izin", () => {
  const work = new Set(["F", "E", "M"]);
  assert.equal(countWorkDays(["F", "E", "M", "N", "R", "CH", "O", "V", "X", "Z", "I", "T", "G"], work), 8);
});

test("semester: S1 Jan–Jun, S2 Jul–Des", () => {
  assert.deepEqual(semesterMonths(2026, 1), ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
  assert.equal(semesterMonths(2026, 2)[0], "2026-07");
});

test("tarif lembur PP 35/2021", () => {
  assert.equal(overtimeMultiplier(1, "workday"), 1.5);
  assert.equal(overtimeMultiplier(2, "workday"), 2);
  assert.equal(overtimeWeightedHours(3, "workday"), 1.5 + 2 + 2);
  assert.equal(overtimeWeightedHours(9, "restday", 6), 7 * 2 + 3 + 4);
  assert.equal(overtimeWeightedHours(10, "holiday", 5), 8 * 2 + 3 + 4);
  assert.equal(overtimeWeightedHours(0.5, "workday"), 0.75);
  assert.equal(hourlyWage(1730000), 10000);
  assert.equal(overtimePay(2, "workday", 1730000), 35000);
});
