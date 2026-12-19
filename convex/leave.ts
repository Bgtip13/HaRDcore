import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertDateKey, requireCompany, requireRole } from "./lib";
import { CATEGORY_STATUS, monthDays, scheduledCode, slotFor, holidayCode, type ShiftPattern } from "./shiftEngine";
import {
  DEFAULT_ANNUAL_LEAVE_THRESHOLD, compensateAnnouncedOff, countWorkDays, eligibleForMenstrualLeave,
  menstrualRemaining, monthEarnsLeave, semesterLeaveEarned, semesterMonths, ageOn, MENSTRUAL_QUOTA_PER_MONTH,
} from "./leaveEngine";

type Thresholds = Record<ShiftPattern, number>;

async function audit(ctx: any, companyId: any, userId: any, action: string, entityType: string, summary: string) {
  const now = Date.now();
  await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action, entityType, summary, createdAt: now, updatedAt: now });
}

async function loadThresholds(ctx: any, companyId: any): Promise<Thresholds> {
  const c = await ctx.db.get(companyId);
  const t = c?.annualLeaveThresholds;
  if (!t) return { ...DEFAULT_ANNUAL_LEAVE_THRESHOLD };
  return { "4G3S": t.g4G3S, "3G3S": t.g3G3S, "2G2S": t.g2G2S, DAY: t.day };
}

async function loadCodes(ctx: any, companyId: any) {
  const rows = await ctx.db.query("attendanceCodes").withIndex("by_company", (q: any) => q.eq("companyId", companyId)).collect();
  return new Map<string, any>(rows.map((r: any) => [r.code, r]));
}

async function monthAttendance(ctx: any, employeeId: any, month: string): Promise<any[]> {
  return await ctx.db.query("attendance").withIndex("by_employee_date", (q: any) => q.eq("employeeId", employeeId).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect();
}

/** Saldo cuti tahunan = buku besar (saldo awal + perolehan + koreksi) − pemakaian (kode yang memotong cuti, mis. N dan G). */
async function balanceFor(ctx: any, companyId: any, employeeId: any, codes: Map<string, any>) {
  const ledger = await ctx.db.query("leaveLedger").withIndex("by_company_employee", (q: any) => q.eq("companyId", companyId).eq("employeeId", employeeId)).collect();
  const credited = ledger.reduce((s: number, r: any) => s + r.days, 0);
  const att = await ctx.db.query("attendance").withIndex("by_employee_date", (q: any) => q.eq("employeeId", employeeId)).collect();
  const used = att.filter((a: any) => a.code && codes.get(a.code)?.deductsLeave).length;
  return { credited, used, balance: credited - used };
}

async function lockedPeriods(ctx: any, companyId: any) {
  const periods = await ctx.db.query("payrollPeriods").withIndex("by_company_period", (q: any) => q.eq("companyId", companyId)).collect();
  return periods.filter((p: any) => p.status === "locked");
}
const dayStart = (dateKey: string) => Date.parse(`${dateKey}T00:00:00Z`);

// ---------------- Ringkasan bulanan ----------------

export const monthSummary = query({
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    const { companyId } = await requireCompany(ctx);
    assertDateKey(`${month}-01`);
    const [employees, depts, codes, thresholds] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("departments").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect(),
      loadCodes(ctx, companyId),
      loadThresholds(ctx, companyId),
    ]);
    const deptById = new Map(depts.map((d) => [String(d._id), d]));
    const workCodes = new Set([...codes.values()].filter((c: any) => c.category === "work").map((c: any) => c.code));
    const refDate = `${month}-01`;
    const rows = [];
    for (const e of employees) {
      const dept = e.departmentId ? deptById.get(String(e.departmentId)) : undefined;
      const att = await monthAttendance(ctx, e._id, month);
      const attCodes = att.map((a) => a.code ?? "").filter(Boolean);
      const chUsed = attCodes.filter((c) => c === "CH").length;
      const eligible = eligibleForMenstrualLeave({ gender: e.gender, birthDateKey: e.birthDateKey }, refDate);
      const workDays = countWorkDays(attCodes, workCodes);
      const bal = await balanceFor(ctx, companyId, e._id, codes);
      rows.push({
        employeeId: e._id, nip: e.nip, fullName: e.fullName, departmentName: dept?.name ?? null, pattern: dept?.pattern ?? null,
        gender: e.gender ?? null, grade: e.grade ?? null, age: e.birthDateKey ? ageOn(e.birthDateKey, refDate) : null,
        menstrualEligible: eligible, menstrualUsed: chUsed, menstrualRemaining: eligible ? menstrualRemaining(chUsed) : 0,
        filledDays: att.length, workDays,
        earnsLeave: dept ? monthEarnsLeave(workDays, dept.pattern, thresholds) : false,
        annualBalance: bal.balance,
        missingBirthDate: !e.birthDateKey,
      });
    }
    return { rows: rows.sort((a, b) => a.nip.localeCompare(b.nip)), thresholds, menstrualQuota: MENSTRUAL_QUOTA_PER_MONTH };
  },
});

// ---------------- Absensi massal per bagian ----------------

export const fillMonth = mutation({
  args: { month: v.string(), departmentId: v.id("departments") },
  handler: async (ctx, { month, departmentId }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    assertDateKey(`${month}-01`);
    const dept = await ctx.db.get(departmentId);
    if (!dept || dept.companyId !== companyId) throw new Error("Bagian tidak ditemukan");
    const [codes, holidayRows, locked] = await Promise.all([
      loadCodes(ctx, companyId),
      ctx.db.query("holidays").withIndex("by_company_date", (q) => q.eq("companyId", companyId)).collect(),
      lockedPeriods(ctx, companyId),
    ]);
    if (codes.size === 0) throw new Error("Katalog kode absensi masih kosong. Buka Kode Absensi dan muat kode bawaan dulu.");
    const holidayByDate = new Map(holidayRows.filter((h) => h.dateKey.startsWith(month)).map((h) => [h.dateKey, h]));
    const employees = (await ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect()).filter((e) => e.departmentId === departmentId);
    const days = monthDays(month);
    // Perubahan jadwal manual (per bagian atau pengecualian karyawan; edit di Jadwal atau impor Excel) mengalahkan pola rotasi dan aturan libur diumumkan.
    const overrideRows = await ctx.db.query("scheduleOverrides").withIndex("by_company_date", (q: any) => q.eq("companyId", companyId).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect();
    const deptOverride = new Map<string, string>(), empOverride = new Map<string, string>();
    for (const o of overrideRows as any[]) { if (o.employeeId) empOverride.set(`${o.employeeId}|${o.dateKey}`, o.code); else if (o.departmentId === departmentId) deptOverride.set(o.dateKey, o.code); }
    let created = 0, skipped = 0, compensated = 0, lockedDays = 0, overridden = 0;
    const warnings: string[] = [];
    const now = Date.now();
    for (const e of employees) {
      const existing = new Set((await monthAttendance(ctx, e._id, month)).map((a) => a.dateKey));
      const existingRows = await monthAttendance(ctx, e._id, month);
      let chUsed = existingRows.filter((a) => a.code === "CH").length;
      const bal = await balanceFor(ctx, companyId, e._id, codes);
      let annual = bal.balance;
      const subject = { gender: e.gender, birthDateKey: e.birthDateKey, grade: e.grade };
      if (e.grade === 80 && !e.birthDateKey) warnings.push(`${e.nip} grade 80 belum punya tanggal lahir; aturan libur diumumkan tidak dijalankan.`);
      for (const dateKey of days) {
        if (existing.has(dateKey)) { skipped++; continue; }
        const t = dayStart(dateKey);
        if (t < e.joinDate - 7 * 3600 * 1000 || (e.exitDate !== undefined && t > e.exitDate)) continue;
        if (locked.some((p: any) => t >= p.startDate && t <= p.endDate)) { lockedDays++; continue; }
        const holiday = holidayByDate.get(dateKey);
        let code: string;
        const manual = empOverride.get(`${e._id}|${dateKey}`) ?? deptOverride.get(dateKey); // pengecualian karyawan menang atas perubahan bagian
        const scheduledOff = manual ? false : slotFor(dept.pattern, dept.group, dateKey) === "L"; // perubahan manual tidak butuh grup pola
        if (manual) {
          code = manual; overridden++;
        } else if (holiday && holiday.isAnnouncedOff === true && holiday.isWorkingDayOverride !== true && !scheduledOff) {
          const comp = compensateAnnouncedOff(subject, dateKey, { menstrualUsedThisMonth: chUsed, annualBalance: annual });
          if (comp) {
            code = comp; compensated++;
            if (comp === "CH") chUsed++;
            if (comp === "N") annual--;
          } else code = holidayCode(holiday);
        } else code = scheduledCode(dept.pattern, dept.group, dateKey, holiday);
        const def = codes.get(code);
        if (!def || !def.isActive) { warnings.push(`Kode ${code} tidak ada di katalog (${dateKey}, ${e.nip}); dilewati.`); continue; }
        const status = CATEGORY_STATUS[def.category as keyof typeof CATEGORY_STATUS];
        if (!status) continue;
        await ctx.db.insert("attendance", { companyId, employeeId: e._id, dateKey, status, code, note: code === "V" ? "Diliburkan, digaji 20%" : undefined, createdAt: now, updatedAt: now });
        created++;
      }
    }
    await audit(ctx, companyId, userId, "attendance.filled", "attendance", `Isi massal ${month} bagian ${dept.code}: ${created} dibuat, ${skipped} sudah ada, ${compensated} kompensasi libur diumumkan, ${overridden} dari jadwal manual`);
    return { employees: employees.length, created, skipped, compensated, overridden, lockedDays, warnings: warnings.slice(0, 20) };
  },
});

// ---------------- Perolehan cuti tahunan per semester ----------------

export const previewSemester = query({
  args: { year: v.number(), half: v.union(v.literal(1), v.literal(2)) },
  handler: async (ctx, { year, half }) => {
    const { companyId } = await requireCompany(ctx);
    const period = `${year}-S${half}`;
    const [employees, depts, codes, thresholds] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("departments").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect(),
      loadCodes(ctx, companyId), loadThresholds(ctx, companyId),
    ]);
    const deptById = new Map(depts.map((d) => [String(d._id), d]));
    const workCodes = new Set([...codes.values()].filter((c: any) => c.category === "work").map((c: any) => c.code));
    const rows = [];
    for (const e of employees) {
      const dept = e.departmentId ? deptById.get(String(e.departmentId)) : undefined;
      if (!dept) continue;
      const monthly: number[] = [];
      for (const m of semesterMonths(year, half)) {
        const att = await monthAttendance(ctx, e._id, m);
        monthly.push(countWorkDays(att.map((a) => a.code ?? "").filter(Boolean), workCodes));
      }
      const credited = (await ctx.db.query("leaveLedger").withIndex("by_company_employee", (q) => q.eq("companyId", companyId).eq("employeeId", e._id)).collect()).some((r) => r.type === "earn" && r.period === period);
      rows.push({ employeeId: e._id, nip: e.nip, fullName: e.fullName, pattern: dept.pattern, monthly, earned: semesterLeaveEarned(monthly, dept.pattern, thresholds), alreadyCredited: credited });
    }
    return { period, rows: rows.sort((a, b) => a.nip.localeCompare(b.nip)), thresholds };
  },
});

export const creditSemester = mutation({
  args: { year: v.number(), half: v.union(v.literal(1), v.literal(2)) },
  handler: async (ctx, { year, half }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const period = `${year}-S${half}`;
    const [employees, depts, codes, thresholds] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("departments").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect(),
      loadCodes(ctx, companyId), loadThresholds(ctx, companyId),
    ]);
    const deptById = new Map(depts.map((d) => [String(d._id), d]));
    const workCodes = new Set([...codes.values()].filter((c: any) => c.category === "work").map((c: any) => c.code));
    const now = Date.now();
    let credited = 0, totalDays = 0, skipped = 0;
    for (const e of employees) {
      const dept = e.departmentId ? deptById.get(String(e.departmentId)) : undefined;
      if (!dept) continue;
      const ledger = await ctx.db.query("leaveLedger").withIndex("by_company_employee", (q) => q.eq("companyId", companyId).eq("employeeId", e._id)).collect();
      if (ledger.some((r) => r.type === "earn" && r.period === period)) { skipped++; continue; }
      const monthly: number[] = [];
      for (const m of semesterMonths(year, half)) {
        const att = await monthAttendance(ctx, e._id, m);
        monthly.push(countWorkDays(att.map((a) => a.code ?? "").filter(Boolean), workCodes));
      }
      const days = semesterLeaveEarned(monthly, dept.pattern, thresholds);
      await ctx.db.insert("leaveLedger", { companyId, employeeId: e._id, type: "earn", days, period, note: `Hari kerja per bulan: ${monthly.join(", ")}`, createdAt: now, updatedAt: now });
      credited++; totalDays += days;
    }
    await audit(ctx, companyId, userId, "leave.credited", "leaveLedger", `Cuti tahun ${period} dikreditkan: ${credited} karyawan, ${totalDays} hari, ${skipped} dilewati (sudah pernah)`);
    return { period, credited, totalDays, skipped };
  },
});

export const adjustLeave = mutation({
  args: { employeeId: v.id("employees"), days: v.number(), type: v.union(v.literal("opening"), v.literal("adjust")), note: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const e = await ctx.db.get(a.employeeId);
    if (!e || e.companyId !== companyId) throw new Error("Karyawan tidak ditemukan");
    if (!Number.isFinite(a.days) || Math.abs(a.days) > 365) throw new Error("Jumlah hari tidak wajar");
    const now = Date.now();
    await ctx.db.insert("leaveLedger", { companyId, employeeId: a.employeeId, type: a.type, days: a.days, note: a.note?.trim() || undefined, createdAt: now, updatedAt: now });
    await audit(ctx, companyId, userId, "leave.adjusted", "leaveLedger", `Saldo cuti ${e.nip} ${a.type === "opening" ? "awal" : "koreksi"} ${a.days} hari`);
  },
});

export const saveThresholds = mutation({
  args: { g4G3S: v.number(), g3G3S: v.number(), g2G2S: v.number(), day: v.number() },
  handler: async (ctx, a) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    for (const n of [a.g4G3S, a.g3G3S, a.g2G2S, a.day]) if (!Number.isInteger(n) || n < 1 || n > 31) throw new Error("Ambang hari kerja harus 1–31");
    await ctx.db.patch(companyId, { annualLeaveThresholds: a, updatedAt: Date.now() });
    await audit(ctx, companyId, userId, "leave.thresholds", "company", `Ambang cuti tahun: 4G3S>${a.g4G3S}, 3G3S>${a.g3G3S}, 2G2S>${a.g2G2S}, Day>${a.day}`);
  },
});
