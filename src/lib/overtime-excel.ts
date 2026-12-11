import * as XLSX from "xlsx";

export type OvertimeUploadRow = { nrp: string; date: string; note?: string; hours: number; kind?: string };

const HEADERS = ["NRP", "TGL", "KET", "LAMA LEMBUR", "JENIS"];

/** Template Excel lembur: NRP, TGL (YYYY-MM-DD), KET, LAMA LEMBUR (jam), JENIS (rutin / emergency). */
export function downloadOvertimeTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    HEADERS,
    ["1234567", "2026-12-11", "Perbaikan mesin", 2, "emergency"],
    ["1234568", "2026-12-11", "Tambah produksi", 3.5, "rutin"],
  ]);
  ws["!cols"] = [{ wch: 14 }, { wch: 12 }, { wch: 32 }, { wch: 14 }, { wch: 12 }];
  const help = XLSX.utils.aoa_to_sheet([
    ["Petunjuk"],
    ["NRP: sama dengan NIP di Data Karyawan."],
    ["TGL: tulis YYYY-MM-DD (contoh 2026-12-11) atau format tanggal Excel."],
    ["LAMA LEMBUR: jumlah jam, boleh pecahan (1.5)."],
    ["JENIS: rutin atau emergency. Kosong dianggap rutin."],
    ["Hapus dua baris contoh sebelum mengunggah."],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Lembur");
  XLSX.utils.book_append_sheet(wb, help, "Petunjuk");
  XLSX.writeFile(wb, "template-lembur.xlsx");
}

export function downloadOvertimeData(rows: { dateKey: string; nip: string; fullName: string; description: string; hours: number; kind: string }[], month: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    [...HEADERS, "NAMA"],
    ...rows.map((r) => [r.nip, r.dateKey, r.description, r.hours, r.kind === "emergency" ? "emergency" : "rutin", r.fullName]),
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Lembur");
  XLSX.writeFile(wb, `lembur-${month}.xlsx`);
}

function toDateKey(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000).toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return s;
}

const pick = (row: Record<string, unknown>, names: string[]) => {
  for (const key of Object.keys(row)) if (names.includes(key.trim().toUpperCase())) return row[key];
  return undefined;
};

export async function parseOvertimeFile(file: File): Promise<OvertimeUploadRow[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: true, defval: "" });
  const out: OvertimeUploadRow[] = [];
  for (const row of json) {
    const nrp = String(pick(row, ["NRP", "NIP"]) ?? "").trim();
    const rawHours = pick(row, ["LAMA LEMBUR", "JAM", "LAMA"]);
    if (!nrp && (rawHours === "" || rawHours === undefined)) continue; // baris kosong
    const hours = typeof rawHours === "number" ? rawHours : Number(String(rawHours ?? "").replace(",", "."));
    out.push({
      nrp, date: toDateKey(pick(row, ["TGL", "TANGGAL"])),
      note: String(pick(row, ["KET", "KETERANGAN"]) ?? "").trim() || undefined,
      hours, kind: String(pick(row, ["JENIS"]) ?? "").trim() || undefined,
    });
  }
  return out;
}
