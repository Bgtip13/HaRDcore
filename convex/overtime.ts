import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertDateKey, requireCompany, requireRole } from "./lib";

const WIB = 7 * 3600 * 1000;
const keyOf = (ts: number) => new Date(ts + WIB).toISOString().slice(0, 10);
const startOf = (dateKey: string) => Date.parse(`${dateKey}T00:00:00+07:00`);

function parseKind(raw: string | undefined): "routine" | "emergency" | null {
  const k = (raw ?? "").trim().toLowerCase();
  if (!k || k === "routine" || k === "rutin" || k === "r") return "routine";
  if (k === "emergency" || k === "darurat" || k === "e") return "emergency";
  return null;
}

/** Rekap lembur: harian, per karyawan, dan total. Jam saja (tarif belum dipakai). */
export const recap = query({
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    const { companyId } = await requireCompany(ctx);
    assertDateKey(`${month}-01`);
    const [y, m] = month.split("-").map(Number);
    const from = startOf(`${month}-01`);
    const to = startOf(`${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`) + 86_399_999;
    const rows = await ctx.db.query("overtime").withIndex("by_company_date", (q) => q.eq("companyId", companyId).gte("date", from).lte("date", to)).collect();
    const out = [];
    for (const r of rows) {
      const e = await ctx.db.get(r.employeeId);
      out.push({ _id: r._id, employeeId: r.employeeId, dateKey: keyOf(r.date), nip: e?.nip ?? "?", fullName: e?.fullName ?? "?", description: r.description ?? "", hours: r.hours, kind: (r.kind ?? "routine") as "routine" | "emergency", dayType: r.dayType ?? null });
    }
    out.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.nip.localeCompare(b.nip));
    const daily = new Map<string, { dateKey: string; routine: number; emergency: number }>();
    const byEmployee = new Map<string, { nip: string; fullName: string; routine: number; emergency: number }>();
    const total = { routine: 0, emergency: 0 };
    for (const r of out) {
      const d = daily.get(r.dateKey) ?? { dateKey: r.dateKey, routine: 0, emergency: 0 };
      d[r.kind] += r.hours; daily.set(r.dateKey, d);
      const e = byEmployee.get(r.nip) ?? { nip: r.nip, fullName: r.fullName, routine: 0, emergency: 0 };
      e[r.kind] += r.hours; byEmployee.set(r.nip, e);
      total[r.kind] += r.hours;
    }
    return { rows: out, daily: [...daily.values()], byEmployee: [...byEmployee.values()].sort((a, b) => a.nip.localeCompare(b.nip)), total };
  },
});

/** Impor lembur dari Excel: NRP/NIP, TGL (YYYY-MM-DD), KET, LAMA LEMBUR (jam), JENIS (rutin/emergency). */
export const importRows = mutation({
  args: { rows: v.array(v.object({ nrp: v.string(), date: v.string(), note: v.optional(v.string()), hours: v.number(), kind: v.optional(v.string()) })) },
  handler: async (ctx, { rows }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (rows.length > 500) throw new Error("Maksimal 500 baris per unggahan");
    const periods = (await ctx.db.query("payrollPeriods").withIndex("by_company_period", (q) => q.eq("companyId", companyId)).collect()).filter((p) => p.status === "locked");
    const results: { row: number; ok: boolean; message: string }[] = [];
    let created = 0, skipped = 0, failed = 0;
    const now = Date.now();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], n = i + 1;
      const fail = (message: string) => { failed++; results.push({ row: n, ok: false, message }); };
      try { assertDateKey(r.date); } catch { fail(`Tanggal "${r.date}" tidak valid (pakai YYYY-MM-DD)`); continue; }
      const kind = parseKind(r.kind);
      if (!kind) { fail(`Jenis "${r.kind}" tidak dikenal (rutin/emergency)`); continue; }
      if (!Number.isFinite(r.hours) || r.hours <= 0 || r.hours > 24) { fail("Lama lembur harus lebih dari 0 dan maksimal 24 jam"); continue; }
      const nrp = r.nrp.trim();
      const emp = await ctx.db.query("employees").withIndex("by_company_nip", (q) => q.eq("companyId", companyId).eq("nip", nrp)).first();
      if (!emp) { fail(`NRP ${nrp} tidak ditemukan`); continue; }
      const date = startOf(r.date);
      if (periods.some((p) => date >= p.startDate && date <= p.endDate)) { fail("Tanggal masuk periode payroll terkunci"); continue; }
      const same = (await ctx.db.query("overtime").withIndex("by_company_date", (q) => q.eq("companyId", companyId).eq("date", date)).collect())
        .some((o) => o.employeeId === emp._id && (o.kind ?? "routine") === kind && o.hours === r.hours && (o.description ?? "") === (r.note?.trim() ?? ""));
      if (same) { skipped++; results.push({ row: n, ok: true, message: "Sudah ada, dilewati" }); continue; }
      await ctx.db.insert("overtime", { companyId, employeeId: emp._id, date, description: r.note?.trim() || undefined, hours: r.hours, hourlyRate: 0, total: 0, kind, createdAt: now, updatedAt: now });
      created++; results.push({ row: n, ok: true, message: "Tersimpan" });
    }
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: "overtime.imported", entityType: "overtime", summary: `Unggah lembur: ${created} baru, ${skipped} dilewati, ${failed} gagal`, createdAt: now, updatedAt: now });
    return { created, skipped, failed, results: results.filter((x) => !x.ok || x.message !== "Tersimpan").slice(0, 100) };
  },
});
