import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertDateKey, requireCompany, requireRole } from "./lib";
import { monthDays, scheduledCode, type ShiftPattern } from "./shiftEngine";
import { normalizeCode, planCell } from "./scheduleLogic";

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Jadwal bisa diubah manual di dua tingkat:
 *  1. BAGIAN  — berlaku untuk semua karyawan bagian itu (alur utama; jumlah baris = jumlah bagian, bukan karyawan).
 *  2. KARYAWAN — pengecualian tambahan untuk satu orang; menang atas tingkat bagian.
 * Jadwal efektif karyawan = pengecualian karyawan → perubahan bagian → jadwal otomatis (pola rotasi + hari libur).
 */
const wibStart = (dateKey: string) => Date.parse(`${dateKey}T00:00:00+07:00`);
const MAX_CELLS_PER_CALL = 600;
const MAX_ROWS_PER_IMPORT = 150;

async function audit(ctx: any, companyId: any, userId: any, action: string, summary: string) {
  const now = Date.now();
  await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action, entityType: "schedule", summary, createdAt: now, updatedAt: now });
}
async function loadCatalog(ctx: any, companyId: any) {
  const rows = await ctx.db.query("attendanceCodes").withIndex("by_company", (q: any) => q.eq("companyId", companyId)).collect();
  return new Map<string, any>(rows.map((r: any) => [r.code, r]));
}
async function loadHolidays(ctx: any, companyId: any, month: string) {
  const rows = await ctx.db.query("holidays").withIndex("by_company_date", (q: any) => q.eq("companyId", companyId).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect();
  return new Map<string, any>(rows.map((h: any) => [h.dateKey, h]));
}
async function loadLocked(ctx: any, companyId: any) {
  const periods = await ctx.db.query("payrollPeriods").withIndex("by_company_period", (q: any) => q.eq("companyId", companyId)).collect();
  return periods.filter((p: any) => p.status === "locked");
}
const isLocked = (locked: any[], dateKey: string) => { const t = wibStart(dateKey); return locked.some((p) => t >= p.startDate && t <= p.endDate); };

/** Kode jadwal otomatis; null bila pola rotasi bagian belum punya grup. */
function patternCode(dept: any, dateKey: string, holiday: any): string | null {
  if (!dept) return null;
  try { return scheduledCode(dept.pattern as ShiftPattern, dept.group, dateKey, holiday); } catch { return null; }
}

/** Jadwal bulanan semua bagian aktif berkaryawan + daftar pengecualian karyawan pada bulan itu. */
export const grid = query({
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    const { companyId } = await requireCompany(ctx);
    assertDateKey(`${month}-01`);
    const [employees, depts, holidays, overrideRows, catalog, locked] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("departments").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect(),
      loadHolidays(ctx, companyId, month),
      ctx.db.query("scheduleOverrides").withIndex("by_company_date", (q) => q.eq("companyId", companyId).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect(),
      loadCatalog(ctx, companyId),
      loadLocked(ctx, companyId),
    ]);
    const days = monthDays(month);
    const counts = new Map<string, number>();
    for (const e of employees) if (e.departmentId) counts.set(String(e.departmentId), (counts.get(String(e.departmentId)) ?? 0) + 1);
    const deptById = new Map(depts.map((d) => [String(d._id), d]));
    const empById = new Map(employees.map((e) => [String(e._id), e]));

    const deptOverrides = new Map<string, Record<string, string>>();
    for (const o of overrideRows as any[]) {
      if (!o.departmentId) continue;
      const k = String(o.departmentId);
      (deptOverrides.get(k) ?? deptOverrides.set(k, {}).get(k)!)[o.dateKey] = o.code;
    }
    const exceptionCount = new Map<string, number>();
    const exceptions: any[] = [];
    for (const o of overrideRows as any[]) {
      if (!o.employeeId) continue;
      const e = empById.get(String(o.employeeId));
      if (!e) continue; // karyawan nonaktif/terhapus
      const dept = e.departmentId ? deptById.get(String(e.departmentId)) : undefined;
      const baseline = (dept && deptOverrides.get(String(dept._id))?.[o.dateKey]) ?? patternCode(dept, o.dateKey, holidays.get(o.dateKey));
      exceptions.push({ employeeId: e._id, nip: e.nip, fullName: e.fullName, departmentId: e.departmentId ?? null, departmentCode: dept?.code ?? "", dateKey: o.dateKey, code: o.code, defaultCode: baseline });
      if (e.departmentId) exceptionCount.set(String(e.departmentId), (exceptionCount.get(String(e.departmentId)) ?? 0) + 1);
    }
    exceptions.sort((a, b) => a.departmentCode.localeCompare(b.departmentCode) || a.nip.localeCompare(b.nip) || a.dateKey.localeCompare(b.dateKey));

    const rows = depts.filter((d) => d.isActive && (counts.get(String(d._id)) ?? 0) > 0)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((d) => ({
        departmentId: d._id, code: d.code, name: d.name, plant: d.plant ?? "", pattern: d.pattern, group: d.group ?? "",
        employeeCount: counts.get(String(d._id)) ?? 0, exceptionCount: exceptionCount.get(String(d._id)) ?? 0,
        defaults: days.map((day) => patternCode(d, day, holidays.get(day))),
        overrides: deptOverrides.get(String(d._id)) ?? {},
      }));
    return {
      days,
      holidays: [...holidays.values()].map((h: any) => ({ dateKey: h.dateKey, name: h.name })),
      lockedDays: days.filter((d) => isLocked(locked, d)),
      codes: [...catalog.values()].filter((c: any) => c.isActive).sort((a: any, b: any) => a.sortOrder - b.sortOrder).map((c: any) => ({ code: c.code, name: c.name, category: c.category })),
      rows, exceptions,
    };
  },
});

/** Karyawan aktif sebuah bagian (untuk memilih orang pada pengecualian). */
export const employeesOfDepartment = query({
  args: { departmentId: v.id("departments") },
  handler: async (ctx, { departmentId }) => {
    const { companyId } = await requireCompany(ctx);
    const list = await ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect();
    return list.filter((e) => e.departmentId === departmentId).sort((a, b) => a.nip.localeCompare(b.nip)).map((e) => ({ _id: e._id, nip: e.nip, fullName: e.fullName }));
  },
});

type Scope = { kind: "dept"; dept: any } | { kind: "emp"; emp: any; dept: any | undefined };
type Item = { scope: Scope; dateKey: string; requested: string | null };
type Report = { set: number; cleared: number; unchanged: number; errors: string[]; errorCount: number };
const labelOf = (s: Scope) => (s.kind === "dept" ? `Bagian ${s.dept.code}` : `NIP ${s.emp.nip}`);

/** Menerapkan (atau, bila dryRun, hanya menghitung) perubahan sel. Dipakai edit manual dan impor Excel. */
async function applyItems(ctx: any, companyId: any, userId: any, items: Item[], dryRun: boolean): Promise<Report> {
  const [catalog, locked] = await Promise.all([loadCatalog(ctx, companyId), loadLocked(ctx, companyId)]);
  if (catalog.size === 0) throw new Error("Katalog kode absensi masih kosong. Buka Kode Absensi dan pasang kode bawaan dulu.");
  const holidayCache = new Map<string, Map<string, any>>();
  const existingCache = new Map<string, Map<string, any>>(); // `d|id|bulan` / `e|id|bulan` → dateKey → baris
  const report: Report = { set: 0, cleared: 0, unchanged: 0, errors: [], errorCount: 0 };
  const fail = (msg: string) => { report.errorCount++; if (report.errors.length < 40) report.errors.push(msg); };
  const now = Date.now();

  async function existingOf(kind: "d" | "e", id: any, month: string) {
    const key = `${kind}|${id}|${month}`;
    if (!existingCache.has(key)) {
      const rows = await ctx.db.query("scheduleOverrides")
        .withIndex(kind === "d" ? "by_department_date" : "by_employee_date", (q: any) => q.eq(kind === "d" ? "departmentId" : "employeeId", id).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect();
      existingCache.set(key, new Map(rows.map((r: any) => [r.dateKey, r])));
    }
    return existingCache.get(key)!;
  }

  for (const { scope, dateKey, requested } of items) {
    const who = labelOf(scope);
    try { assertDateKey(dateKey); } catch { fail(`${who}: tanggal "${dateKey}" tidak valid`); continue; }
    if (isLocked(locked, dateKey)) { fail(`${who} ${dateKey}: periode payroll sudah terkunci`); continue; }
    if (requested !== null) {
      const def = catalog.get(requested);
      if (!def || !def.isActive) { fail(`${who} ${dateKey}: kode "${requested}" tidak ada/aktif di katalog`); continue; }
    }
    const month = dateKey.slice(0, 7);
    if (!holidayCache.has(month)) holidayCache.set(month, await loadHolidays(ctx, companyId, month));
    const holiday = holidayCache.get(month)!.get(dateKey);

    const dept = scope.dept;
    const deptRow = dept ? (await existingOf("d", dept._id, month)).get(dateKey) : undefined;
    const store = scope.kind === "dept" ? await existingOf("d", dept._id, month) : await existingOf("e", scope.emp._id, month);
    const row = store.get(dateKey);
    // Dasar pembanding: bagian → pola otomatis; karyawan → jadwal efektif bagiannya.
    const baseline = scope.kind === "dept" ? patternCode(dept, dateKey, holiday) : (deptRow?.code ?? patternCode(dept, dateKey, holiday));
    const plan = planCell(baseline, row?.code, requested);
    if (plan.action === "none") { report.unchanged++; continue; }
    if (plan.action === "set") {
      report.set++;
      if (!dryRun) {
        if (row) { await ctx.db.patch(row._id, { code: plan.code, updatedBy: userId, updatedAt: now }); store.set(dateKey, { ...row, code: plan.code }); }
        else {
          const doc: any = { companyId, dateKey, code: plan.code, updatedBy: userId, createdAt: now, updatedAt: now };
          if (scope.kind === "dept") doc.departmentId = dept._id; else doc.employeeId = scope.emp._id;
          const id = await ctx.db.insert("scheduleOverrides", doc); store.set(dateKey, { _id: id, code: plan.code });
        }
      }
    } else {
      report.cleared++;
      if (!dryRun && row) { await ctx.db.delete(row._id); store.delete(dateKey); }
    }
  }
  return report;
}

/** Edit manual tingkat bagian dari aplikasi. code = null mengembalikan sel ke jadwal otomatis. */
export const applyDeptCells = mutation({
  args: { cells: v.array(v.object({ departmentId: v.id("departments"), dateKey: v.string(), code: v.union(v.string(), v.null()) })) },
  handler: async (ctx, { cells }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (cells.length > MAX_CELLS_PER_CALL) throw new Error(`Maksimal ${MAX_CELLS_PER_CALL} sel per permintaan`);
    const cache = new Map<string, any>(); const items: Item[] = []; const pre: string[] = [];
    for (const c of cells) {
      const k = String(c.departmentId);
      if (!cache.has(k)) cache.set(k, await ctx.db.get(c.departmentId));
      const dept = cache.get(k);
      if (!dept || dept.companyId !== companyId) { pre.push("Bagian tidak ditemukan"); continue; }
      const requested = c.code === null ? null : normalizeCode(c.code);
      if (requested === undefined) continue;
      items.push({ scope: { kind: "dept", dept }, dateKey: c.dateKey, requested });
    }
    const r = await applyItems(ctx, companyId, userId, items, false);
    if (r.set + r.cleared > 0) await audit(ctx, companyId, userId, "schedule.edited", `Edit jadwal bagian: ${r.set} diubah, ${r.cleared} dikembalikan ke otomatis`);
    return { ...r, errors: [...pre, ...r.errors] };
  },
});

/** Pengecualian untuk satu karyawan (menang atas jadwal bagiannya). */
export const applyEmployeeCells = mutation({
  args: { cells: v.array(v.object({ employeeId: v.id("employees"), dateKey: v.string(), code: v.union(v.string(), v.null()) })) },
  handler: async (ctx, { cells }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (cells.length > MAX_CELLS_PER_CALL) throw new Error(`Maksimal ${MAX_CELLS_PER_CALL} sel per permintaan`);
    const cache = new Map<string, any>(); const deptCache = new Map<string, any>(); const items: Item[] = []; const pre: string[] = [];
    for (const c of cells) {
      const k = String(c.employeeId);
      if (!cache.has(k)) cache.set(k, await ctx.db.get(c.employeeId));
      const emp = cache.get(k);
      if (!emp || emp.companyId !== companyId) { pre.push("Karyawan tidak ditemukan"); continue; }
      const dk = String(emp.departmentId);
      if (emp.departmentId && !deptCache.has(dk)) deptCache.set(dk, await ctx.db.get(emp.departmentId));
      const requested = c.code === null ? null : normalizeCode(c.code);
      if (requested === undefined) continue;
      items.push({ scope: { kind: "emp", emp, dept: emp.departmentId ? deptCache.get(dk) : undefined }, dateKey: c.dateKey, requested });
    }
    const r = await applyItems(ctx, companyId, userId, items, false);
    if (r.set + r.cleared > 0) await audit(ctx, companyId, userId, "schedule.exception", `Pengecualian jadwal karyawan: ${r.set} diubah, ${r.cleared} dihapus`);
    return { ...r, errors: [...pre, ...r.errors] };
  },
});

/** Impor jadwal bagian dari Excel (kunci baris = kode bagian). dryRun = true hanya menghitung. */
export const importDeptGrid = mutation({
  args: { dryRun: v.boolean(), rows: v.array(v.object({ key: v.string(), cells: v.array(v.object({ dateKey: v.string(), code: v.union(v.string(), v.null()) })) })) },
  handler: async (ctx, { dryRun, rows }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (rows.length > MAX_ROWS_PER_IMPORT) throw new Error(`Maksimal ${MAX_ROWS_PER_IMPORT} baris per permintaan`);
    const items: Item[] = []; const unknown: string[] = []; let matched = 0;
    for (const row of rows) {
      const code = row.key.trim();
      const dept = await ctx.db.query("departments").withIndex("by_company_code", (q) => q.eq("companyId", companyId).eq("code", code)).first();
      if (!dept) { unknown.push(code); continue; }
      matched++;
      for (const c of row.cells) {
        const requested = c.code === null ? null : normalizeCode(c.code);
        if (requested === undefined) continue;
        items.push({ scope: { kind: "dept", dept }, dateKey: c.dateKey, requested });
      }
    }
    if (items.length > MAX_CELLS_PER_CALL * 6) throw new Error("Terlalu banyak sel dalam satu permintaan");
    const r = await applyItems(ctx, companyId, userId, items, dryRun);
    if (!dryRun && r.set + r.cleared > 0) await audit(ctx, companyId, userId, "schedule.imported", `Impor jadwal Excel (bagian): ${matched} bagian, ${r.set} diubah, ${r.cleared} dikembalikan ke otomatis`);
    return { ...r, rows: rows.length, matched, unknownKeys: unknown.slice(0, 30), unknownCount: unknown.length };
  },
});

/** Impor pengecualian karyawan dari Excel (baris = NIP + tanggal + kode). */
export const importExceptions = mutation({
  args: { dryRun: v.boolean(), rows: v.array(v.object({ nip: v.string(), dateKey: v.string(), code: v.union(v.string(), v.null()) })) },
  handler: async (ctx, { dryRun, rows }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (rows.length > MAX_CELLS_PER_CALL) throw new Error(`Maksimal ${MAX_CELLS_PER_CALL} baris per permintaan`);
    const items: Item[] = []; const unknown = new Set<string>(); const inactive = new Set<string>();
    const empCache = new Map<string, any>(); const deptCache = new Map<string, any>();
    for (const row of rows) {
      const nip = row.nip.trim();
      if (!empCache.has(nip)) empCache.set(nip, await ctx.db.query("employees").withIndex("by_company_nip", (q) => q.eq("companyId", companyId).eq("nip", nip)).first());
      const emp = empCache.get(nip);
      if (!emp) { unknown.add(nip); continue; }
      if (!emp.isActive) { inactive.add(nip); continue; }
      const dk = String(emp.departmentId);
      if (emp.departmentId && !deptCache.has(dk)) deptCache.set(dk, await ctx.db.get(emp.departmentId));
      const requested = row.code === null ? null : normalizeCode(row.code);
      if (requested === undefined) continue;
      items.push({ scope: { kind: "emp", emp, dept: emp.departmentId ? deptCache.get(dk) : undefined }, dateKey: row.dateKey, requested });
    }
    const r = await applyItems(ctx, companyId, userId, items, dryRun);
    if (!dryRun && r.set + r.cleared > 0) await audit(ctx, companyId, userId, "schedule.imported", `Impor pengecualian jadwal Excel: ${r.set} diubah, ${r.cleared} dihapus`);
    return { ...r, rows: rows.length, unknownNips: [...unknown].slice(0, 30), unknownCount: unknown.size, inactiveCount: inactive.size };
  },
});

/** Hapus perubahan manual satu bagian pada satu bulan, termasuk pengecualian karyawannya (periode terkunci dilewati). */
export const resetMonth = mutation({
  args: { month: v.string(), departmentId: v.id("departments") },
  handler: async (ctx, { month, departmentId }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    assertDateKey(`${month}-01`);
    const dept = await ctx.db.get(departmentId);
    if (!dept || dept.companyId !== companyId) throw new Error("Bagian tidak ditemukan");
    const [employees, rows, locked] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("scheduleOverrides").withIndex("by_company_date", (q) => q.eq("companyId", companyId).gte("dateKey", `${month}-01`).lte("dateKey", `${month}-31`)).collect(),
      loadLocked(ctx, companyId),
    ]);
    const inDept = new Set(employees.filter((e) => e.departmentId === departmentId).map((e) => String(e._id)));
    let deleted = 0, skippedLocked = 0;
    for (const r of rows as any[]) {
      const mine = r.departmentId === departmentId || (r.employeeId && inDept.has(String(r.employeeId)));
      if (!mine) continue;
      if (isLocked(locked, r.dateKey)) { skippedLocked++; continue; }
      await ctx.db.delete(r._id); deleted++;
    }
    if (deleted) await audit(ctx, companyId, userId, "schedule.reset", `Reset jadwal ${month} bagian ${dept.code}: ${deleted} perubahan dihapus`);
    return { deleted, skippedLocked };
  },
});
