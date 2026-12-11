import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertDateKey, requireCompany, requireRole } from "./lib";

export const list = query({
  args: { month: v.optional(v.string()) },
  handler: async (ctx, { month }) => {
    const { companyId } = await requireCompany(ctx);
    const rows = await ctx.db.query("holidays").withIndex("by_company_date", q => q.eq("companyId", companyId)).collect();
    return rows.filter(row => !month || row.dateKey.startsWith(month)).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  },
});

export const save = mutation({
  args: { id: v.optional(v.id("holidays")), dateKey: v.string(), name: v.string(), source: v.string(), isWorkingDayOverride: v.optional(v.boolean()), attendanceCode: v.optional(v.string()), isAnnouncedOff: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    assertDateKey(args.dateKey);
    if (!args.name.trim()) throw new Error("Nama hari libur wajib diisi");
    const existing = await ctx.db.query("holidays").withIndex("by_company_date", q => q.eq("companyId", companyId).eq("dateKey", args.dateKey)).first();
    if (existing && existing._id !== args.id) throw new Error("Tanggal libur sudah terdaftar");
    const now = Date.now();
    const data = { dateKey: args.dateKey, name: args.name.trim(), source: args.source.trim() || "Manual", isWorkingDayOverride: args.isWorkingDayOverride, attendanceCode: args.attendanceCode?.trim().toUpperCase() || undefined, isAnnouncedOff: args.isAnnouncedOff === true ? true : undefined, updatedAt: now };
    const id = args.id ? args.id : existing?._id;
    if (id) {
      const old = await ctx.db.get(id);
      if (!old || old.companyId !== companyId) throw new Error("NOT_FOUND");
      await ctx.db.patch(id, data);
    } else {
      await ctx.db.insert("holidays", { companyId, ...data, createdAt: now });
    }
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: id ? "holiday.updated" : "holiday.created", entityType: "holiday", entityId: id ? String(id) : undefined, summary: `Hari libur ${args.dateKey} disimpan`, createdAt: now, updatedAt: now });
  },
});

export const remove = mutation({
  args: { id: v.id("holidays") },
  handler: async (ctx, { id }) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const row = await ctx.db.get(id);
    if (!row || row.companyId !== companyId) throw new Error("NOT_FOUND");
    await ctx.db.delete(id);
    const now = Date.now();
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: "holiday.deleted", entityType: "holiday", entityId: String(id), summary: `Hari libur ${row.dateKey} dihapus`, createdAt: now, updatedAt: now });
  },
});
