import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

const tenant = { companyId: v.id("companies"), createdAt: v.number(), updatedAt: v.number() };
const money = v.number(); // Store integer rupiah; avoid floating point currency.

export default defineSchema({
  ...authTables,
  companies: defineTable({
    name: v.string(), legalName: v.optional(v.string()), address: v.optional(v.string()),
    city: v.optional(v.string()), logoStorageId: v.optional(v.id("_storage")),
    hrdName: v.optional(v.string()), hrdTitle: v.optional(v.string()),
    officeType: v.optional(v.string()), workDaysPerMonth: v.number(),
    cutoffStart: v.number(), cutoffEnd: v.number(), payday: v.number(),
    deductionRules: v.object({ alpha: money, sickWithoutNote: money, permission: money }),
    timezone: v.string(), currency: v.literal("IDR"), isActive: v.boolean(),
    annualLeaveThresholds: v.optional(v.object({ g4G3S: v.number(), g3G3S: v.number(), g2G2S: v.number(), day: v.number() })),
    ...{ createdAt: v.number(), updatedAt: v.number() },
  }).index("by_name", ["name"]),
  memberships: defineTable({
    companyId: v.id("companies"), userId: v.id("users"),
    role: v.union(v.literal("owner"),v.literal("hrd"),v.literal("finance"),v.literal("viewer")),
    isActive: v.boolean(), createdAt: v.number(),
  }).index("by_user", ["userId"]).index("by_company", ["companyId"]).index("by_company_user", ["companyId","userId"]),
  employees: defineTable({
    ...tenant, nip: v.string(), fullName: v.string(), email: v.optional(v.string()),
    positionId: v.optional(v.id("positions")), employmentStatusId: v.optional(v.id("employmentStatuses")),
    taxStatus: v.union(v.literal("TK/0"),v.literal("TK/1"),v.literal("TK/2"),v.literal("TK/3"),v.literal("K/0"),v.literal("K/1"),v.literal("K/2"),v.literal("K/3")),
    taxProfile: v.optional(v.union(v.literal("permanent_monthly"), v.literal("non_permanent_monthly"), v.literal("non_permanent_daily"))),
    joinDate: v.number(), exitDate: v.optional(v.number()), bankName: v.optional(v.string()),
    bankAccount: v.optional(v.string()), isActive: v.boolean(),
    departmentId: v.optional(v.id("departments")), gender: v.optional(v.union(v.literal("L"), v.literal("P"))),
    birthDateKey: v.optional(v.string()), // "YYYY-MM-DD"; dipakai untuk aturan usia < 50 th (cuti haid, libur diumumkan)
    grade: v.optional(v.number()), // mis. 80; aturan khusus libur diumumkan berlaku untuk grade 80
    contractType: v.optional(v.union(v.literal("PKWT"), v.literal("PKWTT"))),
    contractEndDate: v.optional(v.number()), // akhir kontrak PKWT
    contractEvent: v.optional(v.union(v.literal("kontrak_habis"), v.literal("pensiun"))), // kontrak habis (kontrak kembali) / pensiun (kontrak baru)
    bpjsTkNumber: v.optional(v.string()), bpjsKesNumber: v.optional(v.string()), // input manual
  }).index("by_company_nip", ["companyId","nip"]).index("by_company_name", ["companyId","fullName"]).index("by_company_active", ["companyId","isActive"]),
  // Bagian (kode 6 digit dari HR) + pola sif & grup yang menentukan jadwal otomatis.
  departments: defineTable({
    ...tenant, code: v.string(), name: v.string(), plant: v.optional(v.string()),
    pattern: v.union(v.literal("4G3S"), v.literal("3G3S"), v.literal("2G2S"), v.literal("DAY")),
    group: v.optional(v.union(v.literal("A"), v.literal("B"), v.literal("C"), v.literal("D"))),
    isActive: v.boolean(),
  }).index("by_company", ["companyId"]).index("by_company_code", ["companyId", "code"]),
  // Katalog kode absensi (papan kode): F/E/M, A/B/C, X, G, Z, CH, O, T, N, dst.
  attendanceCodes: defineTable({
    ...tenant, code: v.string(), name: v.string(),
    category: v.union(v.literal("work"), v.literal("off"), v.literal("holiday"), v.literal("leave"), v.literal("sick"), v.literal("permission"), v.literal("absent"), v.literal("note"), v.literal("special")),
    deduction: v.union(v.literal("none"), v.literal("alpha"), v.literal("sickWithoutNote"), v.literal("permission")),
    deductsLeave: v.boolean(), femaleOnly: v.boolean(), needsConfirmation: v.optional(v.boolean()),
    pattern: v.optional(v.union(v.literal("4G3S"), v.literal("3G3S"), v.literal("2G2S"), v.literal("DAY"))),
    isActive: v.boolean(), sortOrder: v.number(),
  }).index("by_company", ["companyId"]).index("by_company_code", ["companyId", "code"]),
  employmentStatuses: defineTable({
    ...tenant, name: v.string(), components: v.object({
      baseSalary: v.boolean(), dailyWage: v.boolean(), positionAllowance: v.boolean(),
      tenureAllowance: v.boolean(), functionalAllowance: v.boolean(), mealAllowance: v.boolean(),
      transportAllowance: v.boolean(), communicationAllowance: v.boolean(),
    }), isActive: v.boolean(),
  }).index("by_company", ["companyId"]),
  positions: defineTable({
    ...tenant, code: v.string(), name: v.string(), baseSalary: money, dailyWage: money,
    positionAllowance: money, tenureAllowance: money, functionalAllowance: money,
    mealAllowance: money, transportAllowance: money, communicationAllowance: money,
  }).index("by_company", ["companyId"]).index("by_company_code", ["companyId","code"]).index("by_company_name", ["companyId","name"]),
  taxConfigurations: defineTable({
    ...tenant, version: v.string(), effectiveFrom: v.number(), mode: v.union(v.literal("automatic"),v.literal("manual")),
    jobExpensePercent: v.number(), jobExpenseCapMonthly: money, ptkpSelfYearly: money,
    ptkpMarriedAdditionalYearly: money, ptkpDependentYearly: money, maxDependents: v.number(),
    brackets: v.array(v.object({ limit: money, ratePercent: v.number() })),
    terBands: v.optional(v.object({
      A: v.array(v.object({ maxGross: v.union(money, v.null()), ratePercent: v.number() })),
      B: v.array(v.object({ maxGross: v.union(money, v.null()), ratePercent: v.number() })),
      C: v.array(v.object({ maxGross: v.union(money, v.null()), ratePercent: v.number() })),
    })), isActive: v.boolean(),
    sourceUrl: v.optional(v.string()), notes: v.optional(v.string()),
  }).index("by_company_effective", ["companyId","effectiveFrom"]),
  holidays: defineTable({ ...tenant, dateKey: v.string(), name: v.string(), source: v.string(), isWorkingDayOverride: v.optional(v.boolean()), attendanceCode: v.optional(v.string()), isAnnouncedOff: v.optional(v.boolean()) }).index("by_company_date", ["companyId","dateKey"]),
  attendance: defineTable({
    ...tenant, employeeId: v.id("employees"), dateKey: v.string(),
    status: v.union(v.literal("present"),v.literal("alpha"),v.literal("sick"),v.literal("permission"),v.literal("holiday"),v.literal("leave")),
    note: v.optional(v.string()), verifiedBy: v.optional(v.id("users")),
    code: v.optional(v.string()), // kode absensi pabrik; status tetap diisi untuk kompatibilitas payroll
  }).index("by_company_date", ["companyId","dateKey"]).index("by_employee_date", ["employeeId","dateKey"]),
  // Perubahan jadwal manual. Hanya selisih terhadap jadwal otomatis (pola rotasi + hari libur) yang disimpan.
  // Tingkat bagian (departmentId terisi) berlaku untuk semua karyawan bagian itu; tingkat karyawan (employeeId terisi)
  // adalah pengecualian dan menang atas tingkat bagian. Tepat satu dari keduanya terisi.
  scheduleOverrides: defineTable({
    ...tenant, dateKey: v.string(), code: v.string(),
    departmentId: v.optional(v.id("departments")), employeeId: v.optional(v.id("employees")),
    updatedBy: v.optional(v.id("users")),
  }).index("by_company_date", ["companyId","dateKey"]).index("by_department_date", ["departmentId","dateKey"]).index("by_employee_date", ["employeeId","dateKey"]),
  // Buku besar saldo cuti tahunan: saldo awal, perolehan per semester, dan koreksi manual.
  leaveLedger: defineTable({
    ...tenant, employeeId: v.id("employees"),
    type: v.union(v.literal("opening"), v.literal("earn"), v.literal("adjust")),
    days: v.number(), period: v.optional(v.string()), note: v.optional(v.string()),
  }).index("by_company_employee", ["companyId", "employeeId"]).index("by_company_period", ["companyId", "period"]),
  incentives: defineTable({
    ...tenant, employeeId: v.id("employees"), date: v.number(), description: v.string(),
    value: money, commission: money, total: money,
  }).index("by_company_date", ["companyId","date"]),
  overtime: defineTable({
    ...tenant, employeeId: v.id("employees"), date: v.number(), description: v.optional(v.string()),
    hours: v.number(), hourlyRate: money, total: money,
    kind: v.optional(v.union(v.literal("routine"), v.literal("emergency"))),
    dayType: v.optional(v.union(v.literal("workday"), v.literal("restday"), v.literal("holiday"))),
  }).index("by_company_date", ["companyId","date"]),
  deductions: defineTable({
    ...tenant, employeeId: v.id("employees"), date: v.number(),
    category: v.string(), description: v.optional(v.string()), amount: money,
  }).index("by_company_date", ["companyId","date"]),
  bpjsSettings: defineTable({
    ...tenant, employeeId: v.id("employees"), healthRatePercent: v.number(),
    healthWageCap: money, healthAmount: money, employmentRatePercent: v.number(),
    employmentAmount: money, note: v.optional(v.string()), effectiveFrom: v.number(),
  }).index("by_company_employee", ["companyId","employeeId"]),
  priorEmployerTaxRecords: defineTable({
    ...tenant, employeeId: v.id("employees"), taxYear: v.number(), employerName: v.string(),
    annualGross: money, annualDeductible: money, incomeTaxWithheld: money, note: v.optional(v.string()),
  }).index("by_company", ["companyId"]).index("by_company_employee_year", ["companyId", "employeeId", "taxYear"]).index("by_employee_year", ["employeeId", "taxYear"]),
  payrollPeriods: defineTable({
    ...tenant, periodKey: v.string(), startDate: v.number(), endDate: v.number(),
    status: v.union(v.literal("draft"),v.literal("review"),v.literal("approved"),v.literal("locked"),v.literal("cancelled")),
    totals: v.object({ gross: money, deductions: money, net: money, employees: v.number() }),
    createdBy: v.id("users"), approvedBy: v.optional(v.id("users")),
    lockedAt: v.optional(v.number()), lockedBy: v.optional(v.id("users")),
  }).index("by_company_period", ["companyId","periodKey"]),
  payrollItems: defineTable({
    ...tenant, payrollPeriodId: v.id("payrollPeriods"), employeeId: v.id("employees"),
    employeeSnapshot: v.object({ nip: v.string(), fullName: v.string(), position: v.string(), status: v.string(), bankName: v.optional(v.string()), bankAccount: v.optional(v.string()) }),
    earnings: v.object({ baseSalary: money, allowances: money, incentives: money, overtime: money, gross: money }),
    deductions: v.object({ attendance: money, bpjsHealth: money, bpjsEmployment: money, other: money, incomeTax: money, total: money }),
    netPay: money, calculationVersion: v.string(), taxManualConfirmed: v.optional(v.boolean()), taxRefundStatus: v.optional(v.union(v.literal("pending"), v.literal("approved"), v.literal("paid"))), taxRefundPaidAt: v.optional(v.number()),
    taxCalculation: v.optional(v.object({ method: v.string(), category: v.optional(v.string()), annualGross: v.optional(money), annualDeductible: v.optional(money), annualTax: v.optional(money), previousWithheld: v.optional(money), finalPeriodTax: v.optional(money), taxableIncome: v.optional(money), externalGross: v.optional(money), externalDeductible: v.optional(money), externalWithheld: v.optional(money), dailyPaymentCount: v.optional(v.number()), dailyGrossTotal: v.optional(money) })),
  }).index("by_period", ["payrollPeriodId"]).index("by_employee_period", ["employeeId","payrollPeriodId"]),
  payslips: defineTable({
    ...tenant, payrollItemId: v.id("payrollItems"), storageId: v.optional(v.id("_storage")),
    deliveryStatus: v.union(v.literal("not_sent"),v.literal("queued"),v.literal("sent"),v.literal("failed")),
    sentAt: v.optional(v.number()), openedAt: v.optional(v.number()), recipientEmail: v.optional(v.string()),
  }).index("by_company_status", ["companyId","deliveryStatus"]),
  auditLogs: defineTable({
    ...tenant, actorUserId: v.id("users"), action: v.string(), entityType: v.string(),
    entityId: v.optional(v.string()), summary: v.string(), metadata: v.optional(v.any()),
  }).index("by_company_created", ["companyId","createdAt"]),
  invites: defineTable({
    companyId: v.id("companies"), email: v.string(), role: v.union(v.literal("hrd"),v.literal("finance"),v.literal("viewer")), tokenHash: v.string(), expiresAt: v.number(), acceptedAt: v.optional(v.number()), createdBy: v.id("users"), createdAt: v.number(), updatedAt: v.number(),
  }).index("by_company", ["companyId"]).index("by_token", ["tokenHash"]),
  licenseState: defineTable({
    licenseKeyMasked: v.string(), licenseType: v.union(v.literal("subscription"),v.literal("lifetime")),
    status: v.union(v.literal("active"),v.literal("grace_period"),v.literal("expired"),v.literal("revoked")),
    activatedAt: v.number(), expiresAt: v.optional(v.number()), lastValidatedAt: v.optional(v.number()),
    graceEndsAt: v.optional(v.number()), installationId: v.string(), signedEntitlement: v.optional(v.string()),
  }).index("by_installation", ["installationId"]),
});
