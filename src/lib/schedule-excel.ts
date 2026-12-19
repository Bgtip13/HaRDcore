import * as XLSX from "xlsx";
import { CATEGORY_LABEL, type CodeCategory } from "../../convex/shiftEngine";
import { normalizeCode } from "../../convex/scheduleLogic";
import { buildDeptAoA, buildExceptionAoA, parseDeptAoA, parseExceptionAoA, type DeptGridRow, type ExceptionRow, type ParseResult, type ParsedDeptRow, type ParsedException } from "./schedule-grid";

const MAX_BYTES = 5 * 1024 * 1024;

const HELP: string[][] = [
  ["Cara memakai berkas jadwal"],
  [""],
  ["LEMBAR \"Jadwal\" — satu baris per BAGIAN, satu kolom per tanggal."],
  ["1. Ubah kode pada sel tanggal. Jangan mengubah kolom Kode Bagian dan judul tanggal. Kolom Nama, PT/Area, Pola, Grup, Karyawan hanya informasi."],
  ["2. Kode yang boleh dipakai ada di lembar \"Kode\". Huruf kecil otomatis menjadi huruf besar."],
  ["3. Sel kosong = tidak diubah. Isi \"-\" (atau AUTO / OTOMATIS) untuk mengembalikan sel ke jadwal otomatis dari pola rotasi."],
  ["4. Sel yang sama dengan jadwal otomatis tidak disimpan sebagai perubahan."],
  [""],
  ["LEMBAR \"Pengecualian\" — untuk karyawan tertentu yang jadwalnya berbeda dari bagiannya (opsional, biasanya sedikit baris)."],
  ["5. Tambah baris: NIP, (Nama boleh kosong), Tanggal (2026-12-15), Kode. Pengecualian menang atas jadwal bagian."],
  ["6. Hapus pengecualian: isi kolom Kode dengan \"-\". Menghapus baris dari lembar TIDAK menghapus pengecualian."],
  [""],
  ["UMUM"],
  ["7. Impor lewat Jadwal → Jadwal per bagian → Impor Excel. Aplikasi menampilkan ringkasan perubahan dulu sebelum menerapkannya."],
  ["8. Absensi yang sudah terisi tidak berubah; jadwal dipakai saat \"Isi absensi massal\". Tanggal di periode payroll terkunci ditolak."],
];

export function downloadScheduleWorkbook(opts: { filename: string; days: string[]; rows: DeptGridRow[]; exceptions: ExceptionRow[]; codes: { code: string; name: string; category: string }[] }) {
  const sheet = XLSX.utils.aoa_to_sheet(buildDeptAoA(opts.days, opts.rows));
  sheet["!cols"] = [{ wch: 12 }, { wch: 30 }, { wch: 10 }, { wch: 7 }, { wch: 6 }, { wch: 10 }, ...opts.days.map(() => ({ wch: 11 }))];
  const exc = XLSX.utils.aoa_to_sheet(buildExceptionAoA(opts.exceptions));
  exc["!cols"] = [{ wch: 12 }, { wch: 28 }, { wch: 12 }, { wch: 8 }];
  const codeSheet = XLSX.utils.aoa_to_sheet([["Kode", "Keterangan", "Kategori"], ...opts.codes.map((c) => [c.code, c.name, CATEGORY_LABEL[c.category as CodeCategory] ?? c.category])]);
  codeSheet["!cols"] = [{ wch: 8 }, { wch: 40 }, { wch: 18 }];
  const help = XLSX.utils.aoa_to_sheet(HELP);
  help["!cols"] = [{ wch: 130 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Jadwal");
  XLSX.utils.book_append_sheet(book, exc, "Pengecualian");
  XLSX.utils.book_append_sheet(book, codeSheet, "Kode");
  XLSX.utils.book_append_sheet(book, help, "Petunjuk");
  XLSX.writeFile(book, opts.filename);
}

export type ScheduleFile = { depts: ParseResult<ParsedDeptRow>; exceptions: ParseResult<ParsedException> | null };

export async function readScheduleFile(file: File): Promise<ScheduleFile> {
  if (file.size > MAX_BYTES) throw new Error("Ukuran berkas maksimal 5 MB.");
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error("Pilih berkas Excel (.xlsx, .xls) atau CSV.");
  const book = XLSX.read(await file.arrayBuffer());
  const find = (n: string) => book.SheetNames.find((x) => x.trim().toLowerCase() === n);
  const read = (name: string) => XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: true, blankrows: false, defval: "" });
  const main = find("jadwal") ?? book.SheetNames[0];
  if (!main) throw new Error("Berkas tidak berisi lembar apa pun.");
  const excName = find("pengecualian");
  return { depts: parseDeptAoA(read(main), normalizeCode), exceptions: excName ? parseExceptionAoA(read(excName), normalizeCode) : null };
}
