import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireCompany, requireRole } from "./lib";

const kinds = v.union(v.literal("Karyawan"),v.literal("Jabatan"),v.literal("Aturan Status"),v.literal("Absensi"),v.literal("Insentif"),v.literal("Lembur"),v.literal("Potongan"),v.literal("BPJS"),v.literal("Hari Libur"));
const dateValue = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value ?? "").trim();
  if (!raw) throw new Error("Tanggal wajib diisi");
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00.000Z` : raw;
  const parsed = Date.parse(normalized);
  if (!Number.isFinite(parsed)) throw new Error("Format tanggal tidak valid; gunakan YYYY-MM-DD");
  return parsed;
};
const str = (row: Record<string, unknown>, key: string) => String(row[key] ?? "").trim();
const num = (row: Record<string, unknown>, key: string, optional = false) => {
  const value = row[key]; if ((value === undefined || value === "") && optional) return 0;
  const n = Number(value); if (!Number.isFinite(n) || n < 0) throw new Error(`${key} harus berupa angka ≥ 0`); return Math.round(n);
};
const yes = (value: unknown) => ["YA","YES","TRUE","1","AKTIF"].includes(String(value ?? "").trim().toUpperCase());
async function assertDateOpen(ctx:any,companyId:any,date:number){const periods=await ctx.db.query("payrollPeriods").withIndex("by_company_period",(q:any)=>q.eq("companyId",companyId)).collect();if(periods.some((p:any)=>p.status==="locked"&&date>=p.startDate&&date<=p.endDate))throw new Error("Tanggal termasuk periode payroll terkunci");}

export const importRows = mutation({
  args: { kind: kinds, rows: v.array(v.any()) },
  handler: async (ctx, { kind, rows }) => {
    const { companyId, role, userId } = await requireCompany(ctx);
    requireRole(role, ["owner", "hrd"]);
    if (rows.length > 200) throw new Error("Maksimal 200 baris per batch. Pecah file menjadi beberapa batch.");
    const now = Date.now();
    const results: { row: number; status: "imported" | "skipped" | "failed"; message: string }[] = [];
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index] as Record<string, unknown>;
      try {
        if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Baris tidak valid");
        if (kind === "Jabatan") {
          const code=str(row,"Kode Jabatan"), name=str(row,"Nama Jabatan"); if(!code||!name) throw new Error("Kode dan nama jabatan wajib");
          const exists=await ctx.db.query("positions").withIndex("by_company_code",q=>q.eq("companyId",companyId).eq("code",code)).first(); if(exists){results.push({row:index+2,status:"skipped",message:"Kode jabatan sudah ada"});continue;}
          await ctx.db.insert("positions",{companyId,code,name,baseSalary:num(row,"Gaji Pokok",true),dailyWage:num(row,"Gaji Harian",true),positionAllowance:num(row,"Tunjangan Jabatan",true),tenureAllowance:num(row,"Tunjangan Masa Kerja",true),functionalAllowance:num(row,"Tunjangan Fungsional",true),mealAllowance:num(row,"Tunjangan Konsumsi",true),transportAllowance:num(row,"Tunjangan Transportasi",true),communicationAllowance:num(row,"Tunjangan Komunikasi",true),createdAt:now,updatedAt:now});
        } else if (kind === "Aturan Status") {
          const name=str(row,"Nama Status"); if(!name)throw new Error("Nama status wajib"); const exists=await ctx.db.query("employmentStatuses").withIndex("by_company",q=>q.eq("companyId",companyId)).filter(q=>q.eq(q.field("name"),name)).first();if(exists){results.push({row:index+2,status:"skipped",message:"Status sudah ada"});continue;}
          await ctx.db.insert("employmentStatuses",{companyId,name,components:{baseSalary:yes(row["Gaji Pokok"]),dailyWage:yes(row["Gaji Harian"]),positionAllowance:yes(row["Tunjangan Jabatan"]),tenureAllowance:yes(row["Tunjangan Masa Kerja"]),functionalAllowance:yes(row["Tunjangan Fungsional"]),mealAllowance:yes(row["Tunjangan Konsumsi"]),transportAllowance:yes(row["Tunjangan Transportasi"]),communicationAllowance:yes(row["Tunjangan Komunikasi"])},isActive:yes(row.Aktif),createdAt:now,updatedAt:now});
        } else if (kind === "Hari Libur") {
          const dateKey = str(row, "Tanggal");
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || new Date(`${dateKey}T00:00:00Z`).toISOString().slice(0, 10) !== dateKey) throw new Error("Tanggal harus tanggal kalender valid berformat YYYY-MM-DD");
          const name = str(row, "Nama Hari Libur");
          if (!name) throw new Error("Nama hari libur wajib diisi");
          const exists = await ctx.db.query("holidays").withIndex("by_company_date", q => q.eq("companyId", companyId).eq("dateKey", dateKey)).first();
          if (exists) { results.push({row:index+2,status:"skipped",message:"Tanggal libur sudah terdaftar"}); continue; }
          await ctx.db.insert("holidays", { companyId, dateKey, name, source: str(row, "Sumber") || "Impor Excel", createdAt: now, updatedAt: now });
        } else {
          const nip=str(row,"NIP"); if(!nip)throw new Error("NIP wajib diisi"); const employee=await ctx.db.query("employees").withIndex("by_company_nip",q=>q.eq("companyId",companyId).eq("nip",nip)).first();
          if(kind==="Karyawan"){
            if(employee){results.push({row:index+2,status:"skipped",message:"NIP sudah terdaftar; data lama tidak ditimpa"});continue;}
            const fullName=str(row,"Nama Karyawan");if(!fullName)throw new Error("Nama karyawan wajib");const taxStatus=str(row,"Status PPh21")||"TK/0";if(!/^(TK|K)\/[0-3]$/.test(taxStatus))throw new Error("Status PPh21 tidak valid");
            const code=str(row,"Kode Jabatan");const position=code?await ctx.db.query("positions").withIndex("by_company_code",q=>q.eq("companyId",companyId).eq("code",code)).first():null;if(code&&!position)throw new Error(`Kode jabatan ${code} tidak ditemukan`);
            const statusName=str(row,"Status Kepegawaian");const status=statusName?await ctx.db.query("employmentStatuses").withIndex("by_company",q=>q.eq("companyId",companyId)).filter(q=>q.eq(q.field("name"),statusName)).first():null;if(statusName&&!status)throw new Error(`Status ${statusName} belum dibuat`);
            const taxProfileLabel = str(row,"Profil PPh21") || "Pegawai tetap bulanan";
            const taxProfiles: Record<string,"permanent_monthly"|"non_permanent_monthly"|"non_permanent_daily"> = {"Pegawai tetap bulanan":"permanent_monthly","Pegawai tidak tetap bulanan":"non_permanent_monthly","Pegawai tidak tetap harian":"non_permanent_daily"};
            const taxProfile = taxProfiles[taxProfileLabel];
            if (!taxProfile) throw new Error("Profil PPh21 harus Pegawai tetap bulanan, Pegawai tidak tetap bulanan, atau Pegawai tidak tetap harian");
            await ctx.db.insert("employees",{companyId,nip,fullName,email:str(row,"Email")||undefined,positionId:position?._id,employmentStatusId:status?._id,taxStatus:taxStatus as any,taxProfile,joinDate:dateValue(row["Tanggal Masuk"]),exitDate:str(row,"Tanggal Keluar")?dateValue(row["Tanggal Keluar"]):undefined,bankName:str(row,"Nama Bank")||undefined,bankAccount:str(row,"Nomor Rekening")||undefined,isActive:yes(row.Aktif),createdAt:now,updatedAt:now});
          } else {
            if(!employee)throw new Error("NIP belum terdaftar di Master Karyawan");
            if(kind==="Absensi") {const attendanceDate=dateValue(row.Tanggal);await assertDateOpen(ctx,companyId,attendanceDate);const dateKey=new Date(attendanceDate).toISOString().slice(0,10);const map:Record<string,"present"|"alpha"|"sick"|"permission"|"holiday"|"leave">={Hadir:"present",Alfa:"alpha",Sakit:"sick",Izin:"permission",Libur:"holiday",Cuti:"leave"};const status=map[str(row,"Status Kehadiran")];if(!status)throw new Error("Status kehadiran tidak dikenal");const exists=await ctx.db.query("attendance").withIndex("by_employee_date",q=>q.eq("employeeId",employee._id).eq("dateKey",dateKey)).first();if(exists){results.push({row:index+2,status:"skipped",message:"Absensi pada tanggal tersebut sudah ada"});continue;}await ctx.db.insert("attendance",{companyId,employeeId:employee._id,dateKey,status,note:str(row,"Keterangan")||undefined,createdAt:now,updatedAt:now});}
            else if(kind==="Insentif"){const date=dateValue(row.Tanggal);await assertDateOpen(ctx,companyId,date);const value=num(row,"Nilai",true),commission=num(row,"Komisi",true);await ctx.db.insert("incentives",{companyId,employeeId:employee._id,date,description:str(row,"Keterangan Project/Target")||"Impor Excel",value,commission,total:value+commission,createdAt:now,updatedAt:now});}
            else if(kind==="Lembur"){const date=dateValue(row.Tanggal);await assertDateOpen(ctx,companyId,date);const hours=Number(row.Jam),hourlyRate=num(row,"Tarif per Jam",true);if(!Number.isFinite(hours)||hours<=0)throw new Error("Jam harus lebih dari 0");await ctx.db.insert("overtime",{companyId,employeeId:employee._id,date,description:str(row,"Keterangan")||undefined,hours,hourlyRate,total:Math.round(hours*hourlyRate),createdAt:now,updatedAt:now});}
            else if(kind==="Potongan"){const transactionDate=dateValue(row.Tanggal);await assertDateOpen(ctx,companyId,transactionDate);const amount=num(row,"Nominal");if(!str(row,"Kategori"))throw new Error("Kategori wajib diisi");await ctx.db.insert("deductions",{companyId,employeeId:employee._id,date:transactionDate,category:str(row,"Kategori"),description:str(row,"Keterangan")||undefined,amount,createdAt:now,updatedAt:now});}
            else if(kind==="BPJS"){const exists=await ctx.db.query("bpjsSettings").withIndex("by_company_employee",q=>q.eq("companyId",companyId).eq("employeeId",employee._id)).first();if(exists){results.push({row:index+2,status:"skipped",message:"Patokan BPJS sudah ada; tidak ditimpa"});continue;}const health=num(row,"BPJS Kesehatan",true),tk=num(row,"BPJS TK",true);await ctx.db.insert("bpjsSettings",{companyId,employeeId:employee._id,healthRatePercent:1,healthWageCap:12000000,healthAmount:health,employmentRatePercent:3,employmentAmount:tk,note:str(row,"Keterangan")||undefined,effectiveFrom:str(row,"Tanggal Berlaku")?dateValue(row["Tanggal Berlaku"]):now,createdAt:now,updatedAt:now});}
          }
        }
        results.push({row:index+2,status:"imported",message:"Berhasil diimpor"});
      } catch (error) { results.push({row:index+2,status:"failed",message:error instanceof Error?error.message:"Gagal memproses baris"}); }
    }
    await ctx.db.insert("auditLogs",{companyId,actorUserId:userId,action:"data.imported",entityType:kind,summary:`Impor ${kind}: ${results.filter(x=>x.status==="imported").length} berhasil, ${results.filter(x=>x.status==="skipped").length} dilewati, ${results.filter(x=>x.status==="failed").length} gagal`,metadata:{total:rows.length},createdAt:now,updatedAt:now});
    return { total:rows.length, imported:results.filter(x=>x.status==="imported").length, skipped:results.filter(x=>x.status==="skipped").length, failed:results.filter(x=>x.status==="failed").length, results };
  },
});
