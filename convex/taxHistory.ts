import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireCompany, requireRole } from "./lib";

export const list = query({
  args: { employeeId: v.optional(v.id("employees")), taxYear: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { companyId } = await requireCompany(ctx);
    if (args.employeeId) {
      const employee = await ctx.db.get(args.employeeId);
      if (!employee || employee.companyId !== companyId) return [];
    }
    const records = await ctx.db.query("priorEmployerTaxRecords").withIndex("by_company", q => q.eq("companyId", companyId)).collect();
    const filtered = records.filter(record =>
      (args.employeeId === undefined || record.employeeId === args.employeeId) &&
      (args.taxYear === undefined || record.taxYear === args.taxYear)
    );
    return await Promise.all(filtered.map(async record => ({ ...record, employee: await ctx.db.get(record.employeeId) })));
  },
});

export const add = mutation({
  args: {
    employeeId: v.id("employees"), taxYear: v.number(), employerName: v.string(),
    annualGross: v.number(), annualDeductible: v.number(), incomeTaxWithheld: v.number(), note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd", "finance"]);
    const employee = await ctx.db.get(args.employeeId);
    if (!employee || employee.companyId !== companyId) throw new Error("Karyawan tidak ditemukan");
    if (!Number.isInteger(args.taxYear) || args.taxYear < 2000 || args.taxYear > 2100) throw new Error("Tahun pajak tidak valid");
    if (!args.employerName.trim()) throw new Error("Nama perusahaan sebelumnya wajib diisi");
    for (const [label, amount] of [["Penghasilan bruto", args.annualGross], ["Pengurang", args.annualDeductible], ["PPh 21 dipotong", args.incomeTaxWithheld]] as const) {
      if (!Number.isSafeInteger(amount) || amount < 0) throw new Error(`${label} harus berupa rupiah bulat nonnegatif`);
    }
    if (args.annualDeductible > args.annualGross) throw new Error("Total pengurang tidak boleh melebihi penghasilan bruto");
    const duplicate = await ctx.db.query("priorEmployerTaxRecords").withIndex("by_company_employee_year", q => q.eq("companyId", companyId).eq("employeeId", args.employeeId).eq("taxYear", args.taxYear)).filter(q => q.eq(q.field("employerName"), args.employerName.trim())).first();
    if (duplicate) throw new Error("Riwayat perusahaan dan tahun pajak ini sudah dimasukkan");
    const existingItems = await ctx.db.query("payrollItems").withIndex("by_employee_period", q => q.eq("employeeId", args.employeeId)).collect();
    for (const item of existingItems) {
      const period = await ctx.db.get(item.payrollPeriodId);
      if (period?.companyId === companyId && period.status !== "draft" && new Date(period.endDate + 7 * 60 * 60 * 1000).getUTCFullYear() === args.taxYear) {
        throw new Error("Kembalikan payroll ke draft sebelum mengubah riwayat pajak tahun tersebut");
      }
    }
    const now = Date.now();
    const id = await ctx.db.insert("priorEmployerTaxRecords", { ...args, companyId, employerName: args.employerName.trim(), note: args.note?.trim() || undefined, createdAt: now, updatedAt: now });
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: "tax_history.created", entityType: "priorEmployerTaxRecord", entityId: String(id), summary: `Riwayat PPh 21 perusahaan sebelumnya ditambahkan untuk ${employee.fullName}`, createdAt: now, updatedAt: now });
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("priorEmployerTaxRecords") },
  handler: async (ctx, { id }) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd", "finance"]);
    const record = await ctx.db.get(id);
    if (!record || record.companyId !== companyId) throw new Error("NOT_FOUND");
    const items = await ctx.db.query("payrollItems").withIndex("by_employee_period", q => q.eq("employeeId", record.employeeId)).collect();
    for (const item of items) {
      const period = await ctx.db.get(item.payrollPeriodId);
      if (period?.companyId === companyId && period.status !== "draft" && new Date(period.endDate + 7 * 60 * 60 * 1000).getUTCFullYear() === record.taxYear) {
        throw new Error("Kembalikan payroll ke draft sebelum menghapus riwayat pajak tahun tersebut");
      }
    }
    await ctx.db.delete(id);
    const now = Date.now();
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: "tax_history.deleted", entityType: "priorEmployerTaxRecord", entityId: String(id), summary: `Riwayat pajak ${record.employerName} dihapus`, createdAt: now, updatedAt: now });
  },
});
