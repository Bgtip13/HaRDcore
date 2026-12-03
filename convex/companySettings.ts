import { mutation } from "./_generated/server";import { v } from "convex/values";import { assertRupiah, requireCompany,requireRole } from "./lib";
export const updateProfile=mutation({args:{name:v.string(),legalName:v.optional(v.string()),address:v.optional(v.string()),city:v.optional(v.string()),hrdName:v.optional(v.string()),hrdTitle:v.optional(v.string()),officeType:v.optional(v.string()),workDaysPerMonth:v.number(),cutoffStart:v.number(),cutoffEnd:v.number(),payday:v.number(),alpha:v.number(),sickWithoutNote:v.number(),permission:v.number()},handler:async(ctx,a)=>{const {companyId,role,userId}=await requireCompany(ctx);requireRole(role,["owner","hrd"]);if(!a.name.trim()||!Number.isInteger(a.workDaysPerMonth)||a.workDaysPerMonth<1||a.workDaysPerMonth>31||[a.cutoffStart,a.cutoffEnd,a.payday].some(x=>!Number.isInteger(x)||x<1||x>31))throw new Error("Profil atau pengaturan payroll tidak valid"); for(const [label,value] of Object.entries({alpha:a.alpha,sickWithoutNote:a.sickWithoutNote,permission:a.permission}))assertRupiah(value,label);const now=Date.now();await ctx.db.patch(companyId,{name:a.name.trim(),legalName:a.legalName,address:a.address,city:a.city,hrdName:a.hrdName,hrdTitle:a.hrdTitle,officeType:a.officeType,workDaysPerMonth:a.workDaysPerMonth,cutoffStart:a.cutoffStart,cutoffEnd:a.cutoffEnd,payday:a.payday,deductionRules:{alpha:a.alpha,sickWithoutNote:a.sickWithoutNote,permission:a.permission},updatedAt:now});await ctx.db.insert("auditLogs",{companyId,actorUserId:userId,action:"company.profile_updated",entityType:"company",summary:"Profil dan aturan perusahaan diperbarui",createdAt:now,updatedAt:now});}});

export const generateLogoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const { role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    return await ctx.storage.generateUploadUrl();
  },
});

export const setCompanyLogo = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    const metadata = await ctx.storage.getMetadata(storageId);
    if (!metadata || !metadata.contentType?.startsWith("image/")) throw new Error("File logo harus berupa gambar");
    if (metadata.size > 5 * 1024 * 1024) throw new Error("Ukuran logo maksimal 5 MB");
    const now = Date.now();
    await ctx.db.patch(companyId, { logoStorageId: storageId, updatedAt: now });
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: "company.logo_updated", entityType: "company", entityId: String(companyId), summary: "Logo perusahaan diperbarui", createdAt: now, updatedAt: now });
  },
});
