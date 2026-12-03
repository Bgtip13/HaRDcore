import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";

export const createFirstCompany = mutation({
  args: { name: v.string(), city: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("UNAUTHENTICATED");

    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (existing) throw new Error("USER_ALREADY_HAS_COMPANY");

    const now = Date.now();
    const companyId = await ctx.db.insert("companies", {
      name: args.name.trim(),
      city: args.city,
      workDaysPerMonth: 25,
      cutoffStart: 1,
      cutoffEnd: 30,
      payday: 1,
      deductionRules: { alpha: 0, sickWithoutNote: 0, permission: 0 },
      timezone: "Asia/Jakarta",
      currency: "IDR",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("memberships", {
      companyId,
      userId,
      role: "owner",
      isActive: true,
      createdAt: now,
    });

    const baseComponents = {
      baseSalary: true,
      dailyWage: false,
      positionAllowance: true,
      tenureAllowance: true,
      functionalAllowance: true,
      mealAllowance: true,
      transportAllowance: true,
      communicationAllowance: true,
    };
    for (const name of ["Tetap", "Kontrak", "Probation"]) {
      await ctx.db.insert("employmentStatuses", {
        companyId,
        name,
        components: baseComponents,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    await ctx.db.insert("employmentStatuses", {
      companyId,
      name: "Harian",
      components: {
        baseSalary: false,
        dailyWage: true,
        positionAllowance: false,
        tenureAllowance: false,
        functionalAllowance: false,
        mealAllowance: false,
        transportAllowance: false,
        communicationAllowance: false,
      },
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      companyId,
      actorUserId: userId,
      action: "company.created",
      entityType: "company",
      entityId: String(companyId),
      summary: "Perusahaan pertama dibuat",
      createdAt: now,
      updatedAt: now,
    });

    return companyId;
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("isActive"), true))
      .take(2);
    if (memberships.length !== 1) return null;

    const membership = memberships[0];
    const company = await ctx.db.get(membership.companyId);
    return company && company.isActive
      ? {
          company,
          role: membership.role,
          logoUrl: company.logoStorageId
            ? await ctx.storage.getUrl(company.logoStorageId)
            : null,
        }
      : null;
  },
});
