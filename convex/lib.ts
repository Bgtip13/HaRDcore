import { QueryCtx, MutationCtx } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

export async function requireCompany(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("UNAUTHENTICATED");

  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.eq(q.field("isActive"), true))
    .take(2);

  if (memberships.length === 0) throw new Error("NO_COMPANY_MEMBERSHIP");
  if (memberships.length > 1) throw new Error("AMBIGUOUS_COMPANY_MEMBERSHIP");

  const membership = memberships[0];
  const company = await ctx.db.get(membership.companyId);
  if (!company || !company.isActive) throw new Error("COMPANY_INACTIVE");

  return { userId, companyId: membership.companyId, role: membership.role };
}

export function requireRole(role: string, allowed: string[]) {
  if (!allowed.includes(role)) throw new Error("FORBIDDEN");
}

export { assertRupiah, assertTimestamp, assertDateKey } from "./validation";
