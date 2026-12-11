// Aturan kolom sheet "Karyawan"; dipakai bersama oleh preview di browser dan mutation impor.
export const EMPLOYEE_HEADERS = [
  "NIP", "Nama Karyawan", "Email", "Kode Jabatan", "Kode Bagian", "Tanggal Lahir", "Grade",
  "Jenis Kontrak", "Akhir Kontrak", "Kejadian Kepegawaian", "No BPJS Ketenagakerjaan",
  "No BPJS Kesehatan", "Jenis Kelamin", "Status Kepegawaian", "Status PPh21", "Profil PPh21",
  "Tanggal Masuk", "Tanggal Keluar", "Nama Bank", "Nomor Rekening", "Aktif",
] as const;

export const EMPLOYEE_DATE_HEADERS: readonly string[] = ["Tanggal Lahir", "Akhir Kontrak", "Tanggal Masuk", "Tanggal Keluar"];

const text = (row: Record<string, unknown>, key: string) => String(row[key] ?? "").trim();

function choice<T>(row: Record<string, unknown>, key: string, options: Record<string, T>, hint: string): T | undefined {
  const raw = text(row, key).toLowerCase();
  if (!raw) return undefined;
  if (!Object.hasOwn(options, raw)) throw new Error(`${key} harus ${hint}`);
  return options[raw];
}

// Menerima YYYY-MM-DD atau DD/MM/YYYY, mengembalikan YYYY-MM-DD.
function dateKey(row: Record<string, unknown>, key: string) {
  const raw = text(row, key);
  if (!raw) return undefined;
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const iso = local ? `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}` : raw;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso)
    throw new Error(`${key} tidak valid; gunakan YYYY-MM-DD atau DD/MM/YYYY`);
  return iso;
}

const timestamp = (iso: string | undefined) => (iso ? Date.parse(`${iso}T00:00:00.000Z`) : undefined);

export function parseEmployeeRow(row: Record<string, unknown>) {
  const nip = text(row, "NIP");
  const fullName = text(row, "Nama Karyawan");
  if (!nip || !fullName) throw new Error("NIP dan Nama Karyawan wajib diisi");
  if (!/^[A-Za-z0-9._/-]{2,40}$/.test(nip)) throw new Error("Format NIP tidak valid");
  if (fullName.length > 160) throw new Error("Nama Karyawan terlalu panjang");
  const email = text(row, "Email") || undefined;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email tidak valid");
  const gradeText = text(row, "Grade");
  const grade = gradeText ? Number(gradeText) : undefined;
  if (grade !== undefined && (!Number.isInteger(grade) || grade < 0 || grade > 999)) throw new Error("Grade harus bilangan bulat 0–999");
  const taxStatus = (text(row, "Status PPh21").toUpperCase() || "TK/0") as "TK/0" | "TK/1" | "TK/2" | "TK/3" | "K/0" | "K/1" | "K/2" | "K/3";
  if (!/^(TK|K)\/[0-3]$/.test(taxStatus)) throw new Error("Status PPh21 harus TK/0–TK/3 atau K/0–K/3");
  const taxProfile = choice(row, "Profil PPh21", {
    "pegawai tetap bulanan": "permanent_monthly",
    "pegawai tetap / kontrak bulanan": "permanent_monthly",
    "pegawai tidak tetap bulanan": "non_permanent_monthly",
    "pegawai tidak tetap dibayar bulanan": "non_permanent_monthly",
    "pegawai tidak tetap harian": "non_permanent_daily",
    "pegawai tidak tetap dibayar harian": "non_permanent_daily",
  } as const, "Pegawai tetap bulanan, Pegawai tidak tetap bulanan, atau Pegawai tidak tetap harian") ?? "permanent_monthly";
  const joinDate = timestamp(dateKey(row, "Tanggal Masuk"));
  if (joinDate === undefined) throw new Error("Tanggal Masuk wajib diisi");
  const exitDate = timestamp(dateKey(row, "Tanggal Keluar"));
  if (exitDate !== undefined && exitDate < joinDate) throw new Error("Tanggal Keluar tidak boleh sebelum Tanggal Masuk");

  return {
    positionCode: text(row, "Kode Jabatan"),
    departmentCode: text(row, "Kode Bagian"),
    statusName: text(row, "Status Kepegawaian"),
    data: {
      nip, fullName, email, grade, taxStatus, taxProfile, joinDate, exitDate,
      birthDateKey: dateKey(row, "Tanggal Lahir"),
      contractType: choice(row, "Jenis Kontrak", { pkwt: "PKWT", pkwtt: "PKWTT" } as const, "PKWT atau PKWTT"),
      contractEndDate: timestamp(dateKey(row, "Akhir Kontrak")),
      contractEvent: choice(row, "Kejadian Kepegawaian", { normal: undefined, "kontrak habis": "kontrak_habis", pensiun: "pensiun" } as const, "Normal, Kontrak habis, atau Pensiun"),
      bpjsTkNumber: text(row, "No BPJS Ketenagakerjaan") || undefined,
      bpjsKesNumber: text(row, "No BPJS Kesehatan") || undefined,
      gender: choice(row, "Jenis Kelamin", { l: "L", "laki-laki": "L", p: "P", perempuan: "P" } as const, "L atau P"),
      bankName: text(row, "Nama Bank") || undefined,
      bankAccount: text(row, "Nomor Rekening") || undefined,
      isActive: choice(row, "Aktif", { ya: true, yes: true, true: true, "1": true, aktif: true, tidak: false, no: false, false: false, "0": false, nonaktif: false }, "YA atau TIDAK") ?? true,
    },
  };
}
