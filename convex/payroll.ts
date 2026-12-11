import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireCompany, requireRole } from "./lib";
import { calculateAnnualJobExpense, calculateAnnualReconciliation, calculateDailyNonMonthlyTax, calculateMonthlyTer, isFinalTaxPeriod, monthlyTerCategory } from "./indonesiaTax";

export const calculatePeriod = mutation({
  args:{periodKey:v.string(),startDate:v.number(),endDate:v.number()},
  handler:async(ctx,args)=>{
    const {companyId,userId,role}=await requireCompany(ctx);requireRole(role,["owner","hrd","finance"]);
    if(args.endDate<args.startDate)throw new Error("Rentang periode tidak valid");
    const existing=await ctx.db.query("payrollPeriods").withIndex("by_company_period",q=>q.eq("companyId",companyId).eq("periodKey",args.periodKey)).first();
    if(existing&&existing.status!=="draft")throw new Error("Periode sudah diproses dan tidak dapat dihitung ulang");
    if(existing){const oldItems=await ctx.db.query("payrollItems").withIndex("by_period",q=>q.eq("payrollPeriodId",existing._id)).collect();for(const item of oldItems)await ctx.db.delete(item._id);}
    const company=await ctx.db.get(companyId);if(!company)throw new Error("Perusahaan tidak ditemukan");
    const [activeEmployees, inactiveEmployees] = await Promise.all([
      ctx.db.query("employees").withIndex("by_company_active", q => q.eq("companyId", companyId).eq("isActive", true)).collect(),
      ctx.db.query("employees").withIndex("by_company_active", q => q.eq("companyId", companyId).eq("isActive", false)).collect(),
    ]);
    const employees = [...activeEmployees, ...inactiveEmployees.filter(employee =>
      employee.exitDate !== undefined && employee.exitDate >= args.startDate && employee.exitDate <= args.endDate
    )];
    const taxConfig=await ctx.db.query("taxConfigurations").withIndex("by_company_effective",q=>q.eq("companyId",companyId)).filter(q=>q.lte(q.field("effectiveFrom"),args.endDate)).order("desc").first();
    if(!taxConfig) throw new Error("Konfigurasi PPh 21 belum dibuat. Atur terlebih dahulu di menu Aturan PPh 21.");

    const periodDate = new Date(args.endDate + 7 * 60 * 60 * 1000);
    const taxYear = periodDate.getUTCFullYear();
    
    if (taxConfig.mode === "automatic" && !taxConfig.terBands) throw new Error("Tabel TER kategori A/B/C belum dikonfigurasi. Gunakan mode manual sampai tabel resmi dimasukkan.");
    const codeRules=new Map((await ctx.db.query("attendanceCodes").withIndex("by_company",q=>q.eq("companyId",companyId)).collect()).map(c=>[c.code,c.deduction as string]));
    let grossTotal=0,deductionTotal=0,netTotal=0,count=0;
    const periodId=existing?existing._id:await ctx.db.insert("payrollPeriods",{companyId,periodKey:args.periodKey,startDate:args.startDate,endDate:args.endDate,status:"draft",totals:{gross:0,deductions:0,net:0,employees:0},createdBy:userId,createdAt:Date.now(),updatedAt:Date.now()});
    for(const employee of employees){
      if (employee.joinDate > args.endDate || (employee.exitDate !== undefined && employee.exitDate < args.startDate)) continue;
      if (!employee.isActive && (employee.exitDate === undefined || employee.exitDate > args.endDate)) continue;
      const isFinalEmployeePeriod = isFinalTaxPeriod(args.endDate, args.startDate, employee.exitDate);
      const employeePeriodEnd = employee.exitDate === undefined ? args.endDate : Math.min(args.endDate, employee.exitDate);
      const employeePeriodEndKey = new Date(employeePeriodEnd + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const position=employee.positionId?await ctx.db.get(employee.positionId):null;
      const status=employee.employmentStatusId?await ctx.db.get(employee.employmentStatusId):null;
      const allowed=status?.components;
      const base=allowed?.baseSalary===false?0:(position?.baseSalary??0);
      const daily=allowed?.dailyWage===false?0:(position?.dailyWage??0);
      const allowance=(allowed?.positionAllowance===false?0:(position?.positionAllowance??0))+(allowed?.tenureAllowance===false?0:(position?.tenureAllowance??0))+(allowed?.functionalAllowance===false?0:(position?.functionalAllowance??0))+(allowed?.mealAllowance===false?0:(position?.mealAllowance??0))+(allowed?.transportAllowance===false?0:(position?.transportAllowance??0))+(allowed?.communicationAllowance===false?0:(position?.communicationAllowance??0));
      const attendance=await ctx.db.query("attendance").withIndex("by_company_date",q=>q.eq("companyId",companyId)).filter(q=>q.and(q.gte(q.field("dateKey"),new Date(args.startDate+7*60*60*1000).toISOString().slice(0,10)),q.lte(q.field("dateKey"),employeePeriodEndKey),q.eq(q.field("employeeId"),employee._id))).collect();
      // Rekaman berkode (F/E/M, O, T, I, ...) mengikuti aturan potongan di master Kode Absensi.
      const ruleOf=(x:any):string=>{if(x.code){const def=codeRules.get(x.code);if(def)return def;}return x.status==="alpha"?"alpha":x.status==="sick"?(x.note?.trim()?"none":"sickWithoutNote"):x.status==="permission"?"permission":"none";};
      const counts={
        alpha:attendance.filter(x=>ruleOf(x)==="alpha").length,
        sickWithoutNote:attendance.filter(x=>ruleOf(x)==="sickWithoutNote").length,
        permission:attendance.filter(x=>ruleOf(x)==="permission").length,
      };
      const attendanceDeduction=daily>0?0:counts.alpha*company.deductionRules.alpha+counts.sickWithoutNote*company.deductionRules.sickWithoutNote+counts.permission*company.deductionRules.permission;
      const incentiveRows=await ctx.db.query("incentives").withIndex("by_company_date",q=>q.eq("companyId",companyId)).filter(q=>q.and(q.gte(q.field("date"),args.startDate),q.lte(q.field("date"),employeePeriodEnd),q.eq(q.field("employeeId"),employee._id))).collect();
      const overtimeRows=await ctx.db.query("overtime").withIndex("by_company_date",q=>q.eq("companyId",companyId)).filter(q=>q.and(q.gte(q.field("date"),args.startDate),q.lte(q.field("date"),employeePeriodEnd),q.eq(q.field("employeeId"),employee._id))).collect();
      const otherRows=await ctx.db.query("deductions").withIndex("by_company_date",q=>q.eq("companyId",companyId)).filter(q=>q.and(q.gte(q.field("date"),args.startDate),q.lte(q.field("date"),employeePeriodEnd),q.eq(q.field("employeeId"),employee._id))).collect();
      const bpjs=await ctx.db.query("bpjsSettings").withIndex("by_company_employee",q=>q.eq("companyId",companyId).eq("employeeId",employee._id)).first();
      const incentives=incentiveRows.reduce((s,x)=>s+x.total,0), overtime=overtimeRows.reduce((s,x)=>s+x.total,0), other=otherRows.reduce((s,x)=>s+x.amount,0);
      const wage= daily>0 ? daily*attendance.filter(x=>x.status==="present").length : base;
      const earningsBase=wage+allowance;const gross=earningsBase+incentives+overtime;
      const bpjsHealth=bpjs?.healthAmount??0,bpjsEmployment=bpjs?.employmentAmount??0;
      let incomeTax = 0;
      let taxCalculation: { method: string; category?: string; annualGross?: number; annualDeductible?: number; annualTax?: number; previousWithheld?: number; finalPeriodTax?: number; taxableIncome?: number; externalGross?: number; externalDeductible?: number; externalWithheld?: number; dailyPaymentCount?: number; dailyGrossTotal?: number } | undefined;
      if (taxConfig.mode === "automatic") {
        const taxProfile = employee.taxProfile ?? "permanent_monthly";
        if (taxProfile === "non_permanent_daily") {
          if (daily <= 0) throw new Error(`Profil PPh harian untuk ${employee.nip} membutuhkan nilai upah harian pada jabatan.`);
          const presentDates = attendance.filter(x => x.status === "present").map(x => x.dateKey);
          if (allowance > 0 && presentDates.length === 0) throw new Error(`Karyawan harian ${employee.nip} memiliki tunjangan tetapi tidak memiliki hari pembayaran hadir; periksa data absensi.`);
          const presentDateSet = new Set(presentDates);
          const allowancePerDay = presentDates.length ? allowance / presentDates.length : 0;
          const incentiveByDate = new Map<string, number>();
          for (const row of incentiveRows) { const key = new Date(row.date + 7 * 60 * 60 * 1000).toISOString().slice(0, 10); incentiveByDate.set(key, (incentiveByDate.get(key) ?? 0) + row.total); }
          const overtimeByDate = new Map<string, number>();
          for (const row of overtimeRows) { const key = new Date(row.date + 7 * 60 * 60 * 1000).toISOString().slice(0, 10); overtimeByDate.set(key, (overtimeByDate.get(key) ?? 0) + row.total); }
          const paymentDates = new Set([...presentDates, ...incentiveByDate.keys(), ...overtimeByDate.keys()]);
          const dailyGrossValues = [...paymentDates].map(dateKey => Math.round((presentDateSet.has(dateKey) ? daily + allowancePerDay : 0) + (incentiveByDate.get(dateKey) ?? 0) + (overtimeByDate.get(dateKey) ?? 0)));
          incomeTax = dailyGrossValues.reduce((total, dayGross) => total + calculateDailyNonMonthlyTax(dayGross, taxConfig.brackets), 0);
          taxCalculation = { method: "daily-non-monthly-ter-and-pasal-17", dailyPaymentCount: dailyGrossValues.length, dailyGrossTotal: dailyGrossValues.reduce((total, value) => total + value, 0) };
        } else if (taxProfile === "permanent_monthly" && isFinalEmployeePeriod) {
          const [marital, dependentRaw] = employee.taxStatus.split("/");
          const dependents = Math.min(Number(dependentRaw) || 0, taxConfig.maxDependents);
          const annualPtkp = taxConfig.ptkpSelfYearly + (marital === "K" ? taxConfig.ptkpMarriedAdditionalYearly : 0) + dependents * taxConfig.ptkpDependentYearly;
          const employeePeriodItems = await ctx.db.query("payrollItems").withIndex("by_employee_period", q => q.eq("employeeId", employee._id)).collect();
          let priorGross = 0, previousWithheld = 0;
          const monthlyGross = new Map<string, number>();
          for (const priorItem of employeePeriodItems) {
            if (priorItem.payrollPeriodId === periodId) continue;
            const priorPeriod = await ctx.db.get(priorItem.payrollPeriodId);
            if (!priorPeriod || priorPeriod.companyId !== companyId || priorPeriod.status === "cancelled") continue;
            const priorDate = new Date(priorPeriod.endDate + 7 * 60 * 60 * 1000);
            if (priorDate.getUTCFullYear() !== taxYear || priorPeriod.endDate >= args.startDate) continue;
            if (priorPeriod.status !== "locked") throw new Error(`Payroll periode ${priorPeriod.periodKey} untuk ${employee.nip} harus dikunci sebelum rekonsiliasi pajak akhir.`);
            const monthKey = `${priorDate.getUTCFullYear()}-${priorDate.getUTCMonth()}`;
            monthlyGross.set(monthKey, (monthlyGross.get(monthKey) ?? 0) + priorItem.earnings.gross);
            priorGross += priorItem.earnings.gross;
            previousWithheld += priorItem.deductions.incomeTax;
          }
          const currentMonthKey = `${taxYear}-${periodDate.getUTCMonth()}`;
          monthlyGross.set(currentMonthKey, (monthlyGross.get(currentMonthKey) ?? 0) + gross);
          const annualGross = priorGross + gross;
          const annualDeductible = calculateAnnualJobExpense([...monthlyGross.values()], taxConfig.jobExpensePercent, taxConfig.jobExpenseCapMonthly);
          const externalRecords = await ctx.db.query("priorEmployerTaxRecords").withIndex("by_company_employee_year", q => q.eq("companyId", companyId).eq("employeeId", employee._id).eq("taxYear", taxYear)).collect();
          const externalGross = externalRecords.reduce((sum, record) => sum + record.annualGross, 0);
          const externalDeductible = externalRecords.reduce((sum, record) => sum + record.annualDeductible, 0);
          const externalWithheld = externalRecords.reduce((sum, record) => sum + record.incomeTaxWithheld, 0);
          const annualGrossWithExternal = annualGross + externalGross;
          const annualDeductibleWithExternal = annualDeductible + externalDeductible;
          const withheldWithExternal = previousWithheld + externalWithheld;
          const reconciliation = calculateAnnualReconciliation({ annualGross: annualGrossWithExternal, annualDeductible: annualDeductibleWithExternal, annualPtkp, previousWithheld: withheldWithExternal, brackets: taxConfig.brackets });
          incomeTax = reconciliation.finalPeriodTax;
          taxCalculation = { method: "annual-reconciliation-pasal-17", annualGross: annualGrossWithExternal, annualDeductible: annualDeductibleWithExternal, annualTax: reconciliation.annualTax, previousWithheld: withheldWithExternal, finalPeriodTax: reconciliation.finalPeriodTax, taxableIncome: reconciliation.taxableIncome, externalGross, externalDeductible, externalWithheld };
        } else {
          const category = monthlyTerCategory(employee.taxStatus);
          const bands = taxConfig.terBands?.[category];
          if (!bands?.length) throw new Error(`Tabel TER kategori ${category} belum tersedia.`);
          incomeTax = calculateMonthlyTer(gross, bands);
          taxCalculation = { method: "monthly-ter", category };
        }
      }
      const total=attendanceDeduction+bpjsHealth+bpjsEmployment+other+incomeTax;const net=gross-total;
      await ctx.db.insert("payrollItems",{companyId,payrollPeriodId:periodId,employeeId:employee._id,employeeSnapshot:{nip:employee.nip,fullName:employee.fullName,position:position?.name??"-",status:status?.name??"-",bankName:employee.bankName,bankAccount:employee.bankAccount},earnings:{baseSalary:wage,allowances:allowance,incentives,overtime,gross},deductions:{attendance:attendanceDeduction,bpjsHealth,bpjsEmployment,other,incomeTax,total},netPay:net,calculationVersion:"hardcore-payroll-2.2",taxManualConfirmed:taxConfig.mode==="automatic",taxRefundStatus:incomeTax<0?"pending":undefined,taxCalculation,createdAt:Date.now(),updatedAt:Date.now()});
      grossTotal+=gross;deductionTotal+=total;netTotal+=net;count++;
    }
    const totals={gross:grossTotal,deductions:deductionTotal,net:netTotal,employees:count};
    await ctx.db.patch(periodId,{startDate:args.startDate,endDate:args.endDate,totals,updatedAt:Date.now()});
    await ctx.db.insert("auditLogs",{companyId,actorUserId:userId,action:"payroll.calculated",entityType:"payrollPeriod",entityId:String(periodId),summary:`Payroll ${args.periodKey} dihitung untuk ${count} karyawan`,createdAt:Date.now(),updatedAt:Date.now()});
    return {periodId,totals};
  }
});

export const listPeriods = query({args:{},handler:async(ctx)=>{const {companyId}=await requireCompany(ctx);return await ctx.db.query("payrollPeriods").withIndex("by_company_period",q=>q.eq("companyId",companyId)).order("desc").collect();}});
export const getPeriodItems = query({args:{periodId:v.id("payrollPeriods")},handler:async(ctx,{periodId})=>{const {companyId}=await requireCompany(ctx);const period=await ctx.db.get(periodId);if(!period||period.companyId!==companyId)throw new Error("NOT_FOUND");return await ctx.db.query("payrollItems").withIndex("by_period",q=>q.eq("payrollPeriodId",periodId)).collect();}});
export const changePeriodStatus = mutation({args:{periodId:v.id("payrollPeriods"),status:v.union(v.literal("review"),v.literal("approved"),v.literal("locked"),v.literal("cancelled"))},handler:async(ctx,{periodId,status})=>{const {companyId,userId,role}=await requireCompany(ctx);requireRole(role,["owner","hrd","finance"]);const period=await ctx.db.get(periodId);if(!period||period.companyId!==companyId)throw new Error("NOT_FOUND");if(status==="review"){const taxConfig=await ctx.db.query("taxConfigurations").withIndex("by_company_effective",q=>q.eq("companyId",companyId)).filter(q=>q.lte(q.field("effectiveFrom"),period.endDate)).order("desc").first();if(taxConfig?.mode==="manual"){const items=await ctx.db.query("payrollItems").withIndex("by_period",q=>q.eq("payrollPeriodId",periodId)).collect();if(items.some(x=>!x.taxManualConfirmed))throw new Error("Lengkapi konfirmasi PPh 21 manual untuk semua karyawan sebelum review.");}}const allowed:Record<string,string[]>={draft:["review","cancelled"],review:["approved","draft","cancelled"],approved:["locked","review"],locked:[],cancelled:[]};if(!allowed[period.status].includes(status))throw new Error(`Perubahan status ${period.status} ke ${status} tidak diizinkan`);const now=Date.now();await ctx.db.patch(periodId,{status,approvedBy:status==="approved"?userId:period.approvedBy,lockedAt:status==="locked"?now:period.lockedAt,lockedBy:status==="locked"?userId:period.lockedBy,updatedAt:now});await ctx.db.insert("auditLogs",{companyId,actorUserId:userId,action:"payroll.status_changed",entityType:"payrollPeriod",entityId:String(periodId),summary:`Payroll ${period.periodKey}: ${period.status} → ${status}`,createdAt:now,updatedAt:now});}});

export const updateManualTax = mutation({
  args: { itemId: v.id("payrollItems"), incomeTax: v.number() },
  handler: async (ctx, { itemId, incomeTax }) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd", "finance"]);
    if (!Number.isSafeInteger(incomeTax) || incomeTax < 0) {
      throw new Error("PPh 21 harus berupa angka rupiah bulat dan tidak boleh negatif");
    }

    const item = await ctx.db.get(itemId);
    if (!item || item.companyId !== companyId) throw new Error("NOT_FOUND");
    const period = await ctx.db.get(item.payrollPeriodId);
    if (!period || period.companyId !== companyId || !["draft", "review"].includes(period.status)) {
      throw new Error("PPh 21 hanya dapat diubah pada periode draft/review");
    }

    if (item.taxCalculation) throw new Error("PPh 21 otomatis tidak dapat diubah manual. Ubah konfigurasi ke mode manual untuk payroll berikutnya.");
    const previousTax = item.deductions.incomeTax;
    const taxDelta = incomeTax - previousTax;
    const total = item.deductions.total + taxDelta;
    const netPay = item.earnings.gross - total;
    await ctx.db.patch(itemId, {
      deductions: { ...item.deductions, incomeTax, total },
      netPay,
      taxManualConfirmed: true,
      updatedAt: Date.now(),
    });

    // Keep period-level totals in sync with the employee snapshot immediately.
    await ctx.db.patch(period._id, {
      totals: {
        ...period.totals,
        deductions: period.totals.deductions + taxDelta,
        net: period.totals.net - taxDelta,
      },
      updatedAt: Date.now(),
    });

    const now = Date.now();
    await ctx.db.insert("auditLogs", {
      companyId,
      actorUserId: userId,
      action: "payroll.manual_tax_updated",
      entityType: "payrollItem",
      entityId: String(itemId),
      summary: `PPh 21 manual ${item.employeeSnapshot.nip} diperbarui`,
      metadata: { previousTax, incomeTax, taxDelta },
      createdAt: now,
      updatedAt: now,
    });
  },
});


export const updateTaxRefundStatus = mutation({
  args: { itemId: v.id("payrollItems"), status: v.union(v.literal("approved"), v.literal("paid")) },
  handler: async (ctx, { itemId, status }) => {
    const { companyId, userId, role } = await requireCompany(ctx);
    requireRole(role, ["owner", "finance"]);
    const item = await ctx.db.get(itemId);
    if (!item || item.companyId !== companyId || item.deductions.incomeTax >= 0) throw new Error("Data pengembalian pajak tidak ditemukan");
    const period = await ctx.db.get(item.payrollPeriodId);
    if (!period || period.companyId !== companyId) throw new Error("NOT_FOUND");
    const current = item.taxRefundStatus ?? "pending";
    if (status === "approved" && current !== "pending") throw new Error("Pengembalian hanya dapat disetujui dari status menunggu");
    if (status === "paid" && (current !== "approved" || period.status !== "locked")) throw new Error("Pengembalian hanya dapat ditandai dibayar setelah disetujui dan payroll dikunci");
    if (status === "approved" && !["review", "approved", "locked"].includes(period.status)) throw new Error("Setujui pengembalian setelah payroll masuk tahap review");
    const now = Date.now();
    await ctx.db.patch(itemId, { taxRefundStatus: status, taxRefundPaidAt: status === "paid" ? now : item.taxRefundPaidAt, updatedAt: now });
    await ctx.db.insert("auditLogs", { companyId, actorUserId: userId, action: `payroll.tax_refund_${status}`, entityType: "payrollItem", entityId: String(itemId), summary: `Pengembalian PPh 21 ${item.employeeSnapshot.nip}: ${status}`, metadata: { amount: Math.abs(item.deductions.incomeTax), periodKey: period.periodKey }, createdAt: now, updatedAt: now });
  },
});
