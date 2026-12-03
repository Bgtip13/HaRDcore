import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { requireCompany, requireRole } from "./lib";

async function digest(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

export const createInvite = mutation({
  args: {
    email: v.string(),
    role: v.union(v.literal("hrd"), v.literal("finance"), v.literal("viewer")),
  },
  handler: async (ctx, { email, role }) => {
    const { companyId, userId, role: actor } = await requireCompany(ctx);
    requireRole(actor, ["owner"]);

    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error("Email tidak valid");
    }

    const raw = crypto.randomUUID() + crypto.randomUUID();
    const tokenHash = await digest(raw);
    const now = Date.now();
    const inviteId = await ctx.db.insert("invites", {
      companyId,
      email: normalized,
      role,
      tokenHash,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      companyId,
      actorUserId: userId,
      action: "user.invited",
      entityType: "invite",
      entityId: String(inviteId),
      summary: `Undangan dibuat untuk ${normalized}`,
      createdAt: now,
      updatedAt: now,
    });

    return { token: raw, expiresAt: now + 7 * 24 * 60 * 60 * 1000 };
  },
});

export const listMembers = query({
  args: {},
  handler: async (ctx) => {
    const { companyId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);

    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_company", (q) => q.eq("companyId", companyId))
      .collect();

    return await Promise.all(
      memberships.map(async (m) => {
        const user = await ctx.db.get(m.userId);
        return {
          membership: m,
          user: user
            ? { name: user.name, email: user.email, image: user.image }
            : null,
        };
      })
    );
  },
});

export const acceptInvite = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("UNAUTHENTICATED");

    const user = await ctx.db.get(userId);
    if (!user) throw new Error("UNAUTHENTICATED");

    if (token.length < 32 || token.length > 256) {
      throw new Error("Undangan tidak valid atau sudah kedaluwarsa");
    }

    const tokenHash = await digest(token);
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
      .first();

    if (!invite || invite.acceptedAt || invite.expiresAt < Date.now()) {
      throw new Error("Undangan tidak valid atau sudah kedaluwarsa");
    }

    if ((user.email ?? "").trim().toLowerCase() !== invite.email) {
      throw new Error("Email akun tidak sesuai undangan");
    }

    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_company_user", (q) =>
        q.eq("companyId", invite.companyId).eq("userId", userId)
      )
      .first();

    if (existing) throw new Error("Akun sudah menjadi anggota perusahaan");

    const now = Date.now();
    await ctx.db.insert("memberships", {
      companyId: invite.companyId,
      userId,
      role: invite.role,
      isActive: true,
      createdAt: now,
    });

    await ctx.db.patch(invite._id, {
      acceptedAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      companyId: invite.companyId,
      actorUserId: userId,
      action: "user.joined",
      entityType: "membership",
      summary: `Anggota ${invite.email} menerima undangan`,
      createdAt: now,
      updatedAt: now,
    });

    return invite.companyId;
  },
});

export const setMemberActive = mutation({
  args: { membershipId: v.id("memberships"), isActive: v.boolean() },
  handler: async (ctx, { membershipId, isActive }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner"]);

    const member = await ctx.db.get(membershipId);
    if (!member || member.companyId !== companyId || member.role === "owner") {
      throw new Error("Anggota tidak ditemukan atau tidak dapat diubah");
    }

    await ctx.db.patch(membershipId, { isActive });
    const now = Date.now();
    await ctx.db.insert("auditLogs", {
      companyId,
      actorUserId: userId,
      action: isActive ? "user.activated" : "user.deactivated",
      entityType: "membership",
      entityId: String(membershipId),
      summary: `Status anggota diperbarui`,
      createdAt: now,
      updatedAt: now,
    });
  },
});
