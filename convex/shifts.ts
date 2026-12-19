import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireCompany, requireRole } from "./lib";
import { DEFAULT_CODES, detectDepartments, genderFromNrp } from "./shiftEngine";

const pattern = v.union(v.literal("4G3S"), v.literal("3G3S"), v.literal("2G2S"), v.literal("DAY"));
const group = v.union(v.literal("A"), v.literal("B"), v.literal("C"), v.literal("D"));
const category = v.union(v.literal("work"), v.literal("off"), v.literal("holiday"), v.literal("leave"), v.literal("sick"), v.literal("permission"), v.literal("absent"), v.literal("note"), v.literal("special"));
const deduction = v.union(v.literal("none"), v.literal("alpha"), v.literal("sickWithoutNote"), v.literal("permission"));
const GROUPS_OF: Record<string, string[]> = { "4G3S": ["A", "B", "C", "D"], "3G3S": ["A", "B", "C"], "2G2S": ["A", "B"], DAY: [] };

async function audit(ctx: any, companyId: any, userId: any, action: string, entityType: string, entityId: string | undefined, summary: string) {
  const now = Date.now();
  await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action, entityType, entityId, summary, createdAt: now, updatedAt: now });
}
function assertPatternGroup(p: string, g: string | undefined) {
  if (p === "DAY") { if (g) throw new Error("Day shift tidak memakai grup"); return; }
  if (!g || !GROUPS_OF[p].includes(g)) throw new Error(`Pola ${p} membutuhkan grup ${GROUPS_OF[p].join("/")}`);
}

// ---------------- Bagian ----------------

export const listDepartments = query({
  args: {},
  handler: async (ctx) => {
    const { companyId } = await requireCompany(ctx);
    const [rows, employees] = await Promise.all([
      ctx.db.query("departments").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect(),
      ctx.db.query("employees").withIndex("by_company_active", (q) => q.eq("companyId", companyId).eq("isActive", true)).collect(),
    ]);
    const counts = new Map<string, number>();
    for (const e of employees) if (e.departmentId) counts.set(String(e.departmentId), (counts.get(String(e.departmentId)) ?? 0) + 1);
    const unassigned = employees.filter((e) => !e.departmentId).length;
    return { rows: rows.map((r) => ({ ...r, employeeCount: counts.get(String(r._id)) ?? 0 })).sort((a, b) => a.code.localeCompare(b.code)), unassigned };
  },
});

export const saveDepartment = mutation({
  args: { id: v.optional(v.id("departments")), code: v.string(), name: v.string(), plant: v.optional(v.string()), pattern, group: v.optional(group), isActive: v.boolean() },
  handler: async (ctx, a) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const code = a.code.trim(), name = a.name.replace(/\s+/g, " ").trim();
    if (!code || !name) throw new Error("Kode dan nama bagian wajib diisi");
    assertPatternGroup(a.pattern, a.group);
    const dup = await ctx.db.query("departments").withIndex("by_company_code", (q) => q.eq("companyId", companyId).eq("code", code)).first();
    if (dup && dup._id !== a.id) throw new Error("Kode bagian sudah digunakan");
    const now = Date.now();
    const data = { code, name, plant: a.plant?.trim() || undefined, pattern: a.pattern, group: a.pattern === "DAY" ? undefined : a.group, isActive: a.isActive, updatedAt: now };
    let id = a.id;
    if (id) {
      const old = await ctx.db.get(id);
      if (!old || old.companyId !== companyId) throw new Error("NOT_FOUND");
      await ctx.db.patch(id, data);
    } else id = await ctx.db.insert("departments", { companyId, ...data, createdAt: now });
    await audit(ctx, companyId, userId, a.id ? "department.updated" : "department.created", "department", String(id), `Bagian ${code} ${name} disimpan`);
    return id;
  },
});

export const deleteDepartment = mutation({
  args: { id: v.id("departments") },
  handler: async (ctx, { id }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const row = await ctx.db.get(id);
    if (!row || row.companyId !== companyId) throw new Error("NOT_FOUND");
    const linked = await ctx.db.query("employees").withIndex("by_company_nip", (q) => q.eq("companyId", companyId)).filter((q) => q.eq(q.field("departmentId"), id)).first();
    if (linked) throw new Error("Bagian masih dipakai karyawan; nonaktifkan saja");
    for (const so of await ctx.db.query("scheduleOverrides").withIndex("by_department_date", (q) => q.eq("departmentId", id)).collect()) await ctx.db.delete(so._id);
    await ctx.db.delete(id);
    await audit(ctx, companyId, userId, "department.deleted", "department", String(id), `Bagian ${row.code} dihapus`);
  },
});

/**
 * Impor dari sheet MASTER_KARYAWAN (NRP, NAMA, KODE BAGIAN, NAMA BAGIAN).
 * Membuat bagian baru (pola & grup terdeteksi otomatis) dan menautkan karyawan berdasarkan NIP = NRP.
 * Bagian yang sudah ada hanya diperbarui namanya; pola/grup hasil koreksi manual tidak ditimpa.
 */
export const importDepartments = mutation({
  args: { rows: v.array(v.object({ nrp: v.optional(v.string()), departmentCode: v.string(), departmentName: v.string() })), fillGender: v.boolean() },
  handler: async (ctx, { rows, fillGender }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (rows.length > 5000) throw new Error("Maksimal 5.000 baris per impor");
    const byCode = new Map<string, string>();
    for (const r of rows) { const c = r.departmentCode.trim(); if (c && r.departmentName.trim()) byCode.set(c, r.departmentName.replace(/\s+/g, " ").trim()); }
    if (!byCode.size) throw new Error("Tidak ada kode/nama bagian yang terbaca");
    const detected = detectDepartments([...byCode.values()]);
    const now = Date.now();
    const idByCode = new Map<string, any>();
    let created = 0, updated = 0;
    for (const [code, name] of byCode) {
      const existing = await ctx.db.query("departments").withIndex("by_company_code", (q) => q.eq("companyId", companyId).eq("code", code)).first();
      if (existing) {
        if (existing.name !== name) { await ctx.db.patch(existing._id, { name, updatedAt: now }); updated++; }
        idByCode.set(code, existing._id);
      } else {
        const d = detected.get(name)!;
        idByCode.set(code, await ctx.db.insert("departments", { companyId, code, name, plant: d.plant, pattern: d.pattern, group: d.group, isActive: true, createdAt: now, updatedAt: now }));
        created++;
      }
    }
    let linked = 0; const missing: string[] = [];
    for (const r of rows) {
      const nrp = r.nrp?.trim();
      if (!nrp) continue;
      const emp = await ctx.db.query("employees").withIndex("by_company_nip", (q) => q.eq("companyId", companyId).eq("nip", nrp)).first();
      if (!emp) { missing.push(nrp); continue; }
      const departmentId = idByCode.get(r.departmentCode.trim());
      const patch: Record<string, unknown> = {};
      if (departmentId && emp.departmentId !== departmentId) patch.departmentId = departmentId;
      if (fillGender && !emp.gender) { const g = genderFromNrp(nrp); if (g) patch.gender = g; }
      if (Object.keys(patch).length) { await ctx.db.patch(emp._id, { ...patch, updatedAt: now }); linked++; }
    }
    await audit(ctx, companyId, userId, "department.imported", "department", undefined, `Impor bagian: ${created} baru, ${updated} diperbarui, ${linked} karyawan ditautkan`);
    return { created, updated, linked, missingCount: missing.length, missingSample: missing.slice(0, 10) };
  },
});

// ---------------- Kode absensi ----------------

export const listCodes = query({
  args: {},
  handler: async (ctx) => {
    const { companyId } = await requireCompany(ctx);
    const rows = await ctx.db.query("attendanceCodes").withIndex("by_company", (q) => q.eq("companyId", companyId)).collect();
    return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  },
});

/** Pasang kode bawaan dari papan kode. Aman diulang: kode yang sudah ada tidak diubah. */
export const seedDefaultCodes = mutation({
  args: {},
  handler: async (ctx) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const now = Date.now(); let added = 0;
    for (const [i, c] of DEFAULT_CODES.entries()) {
      const exists = await ctx.db.query("attendanceCodes").withIndex("by_company_code", (q) => q.eq("companyId", companyId).eq("code", c.code)).first();
      if (exists) continue;
      await ctx.db.insert("attendanceCodes", { companyId, ...c, isActive: true, sortOrder: (i + 1) * 10, createdAt: now, updatedAt: now });
      added++;
    }
    if (added) await audit(ctx, companyId, userId, "attendance_code.seeded", "attendanceCode", undefined, `${added} kode absensi bawaan dipasang`);
    return added;
  },
});

export const saveCode = mutation({
  args: { id: v.optional(v.id("attendanceCodes")), code: v.string(), name: v.string(), category, deduction, deductsLeave: v.boolean(), femaleOnly: v.boolean(), needsConfirmation: v.optional(v.boolean()), pattern: v.optional(pattern), isActive: v.boolean(), sortOrder: v.number() },
  handler: async (ctx, a) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const code = a.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,4}$/.test(code)) throw new Error("Kode berupa 1–4 huruf/angka");
    if (!a.name.trim()) throw new Error("Keterangan kode wajib diisi");
    const dup = await ctx.db.query("attendanceCodes").withIndex("by_company_code", (q) => q.eq("companyId", companyId).eq("code", code)).first();
    if (dup && dup._id !== a.id) throw new Error("Kode sudah ada");
    const now = Date.now();
    const data = { code, name: a.name.trim(), category: a.category, deduction: a.deduction, deductsLeave: a.deductsLeave, femaleOnly: a.femaleOnly, needsConfirmation: a.needsConfirmation, pattern: a.pattern, isActive: a.isActive, sortOrder: a.sortOrder, updatedAt: now };
    let id = a.id;
    if (id) {
      const old = await ctx.db.get(id);
      if (!old || old.companyId !== companyId) throw new Error("NOT_FOUND");
      await ctx.db.patch(id, data);
    } else id = await ctx.db.insert("attendanceCodes", { companyId, ...data, createdAt: now });
    await audit(ctx, companyId, userId, a.id ? "attendance_code.updated" : "attendance_code.created", "attendanceCode", String(id), `Kode absensi ${code} disimpan`);
    return id;
  },
});

export const deleteCode = mutation({
  args: { id: v.id("attendanceCodes") },
  handler: async (ctx, { id }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const row = await ctx.db.get(id);
    if (!row || row.companyId !== companyId) throw new Error("NOT_FOUND");
    const used = await ctx.db.query("attendance").withIndex("by_company_date", (q) => q.eq("companyId", companyId)).filter((q) => q.eq(q.field("code"), row.code)).first();
    if (used) throw new Error("Kode sudah dipakai di data absensi; nonaktifkan saja");
    await ctx.db.delete(id);
    await audit(ctx, companyId, userId, "attendance_code.deleted", "attendanceCode", String(id), `Kode absensi ${row.code} dihapus`);
  },
});
