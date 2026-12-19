/**
 * Bentuk berkas Excel jadwal (murni, tanpa pustaka xlsx agar bisa diuji).
 *
 * Lembar "Jadwal" (per BAGIAN):  Kode Bagian | Nama Bagian | PT/Area | Pola | Grup | Karyawan | 2026-12-01 | 2026-12-02 | …
 *   isi sel tanggal = kode efektif bagian itu (perubahan manual bila ada, selain itu kode otomatis).
 * Lembar "Pengecualian" (per KARYAWAN, jarang): NIP | Nama | Tanggal | Kode
 *   hanya berisi baris yang berbeda dari jadwal bagiannya.
 *
 * Saat diimpor: sel yang sama dengan jadwal otomatis tidak disimpan; sel kosong tidak mengubah apa pun;
 * "-" / AUTO / OTOMATIS mengembalikan sel ke jadwal otomatis (pada Pengecualian: menghapus pengecualian).
 */
export const DEPT_KEY_HEADER = "KODE BAGIAN";
export const DEPT_FIXED_HEADERS = ["Kode Bagian", "Nama Bagian", "PT/Area", "Pola", "Grup", "Karyawan"] as const;
export const EXCEPTION_HEADERS = ["NIP", "Nama", "Tanggal", "Kode"] as const;

export type DeptGridRow = { code: string; name: string; plant: string; pattern: string; group: string; employeeCount: number; codes: string[] };
export type ExceptionRow = { nip: string; fullName: string; dateKey: string; code: string };
export type ParsedCell = { dateKey: string; code: string | null };
export type ParsedDeptRow = { key: string; cells: ParsedCell[] };
export type ParsedException = { nip: string; dateKey: string; code: string | null };
export type ParseResult<R> = { rows: R[]; dateKeys: string[]; skippedRows: number; problems: string[] };

export function buildDeptAoA(days: string[], rows: DeptGridRow[]): (string | number)[][] {
  return [[...DEPT_FIXED_HEADERS, ...days], ...rows.map((r) => [r.code, r.name, r.plant, r.pattern, r.group, r.employeeCount, ...r.codes])];
}
export function buildExceptionAoA(rows: ExceptionRow[]): string[][] {
  return [[...EXCEPTION_HEADERS], ...rows.map((r) => [r.nip, r.fullName, r.dateKey, r.code])];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Mengenali tanggal: "2026-12-01", "01/12/2026" (hari/bulan/tahun), atau nomor seri tanggal Excel. */
export function toDateKey(h: unknown): string | null {
  if (typeof h === "number" && Number.isFinite(h) && h > 36526 && h < 73050) { // 2000-01-01 … 2099-12-31
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(h) * 86_400_000).toISOString().slice(0, 10);
  }
  if (typeof h !== "string") return null;
  const s = h.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

const norm = (x: unknown) => String(x ?? "").trim().toUpperCase().replace(/\s+/g, " ");
type Normalize = (raw: unknown) => string | null | undefined; // undefined = kosong, null = kembali otomatis

/** Membaca lembar jadwal bagian menjadi baris impor. */
export function parseDeptAoA(aoa: unknown[][], normalize: Normalize): ParseResult<ParsedDeptRow> {
  const problems: string[] = [];
  const headerIdx = aoa.slice(0, 15).findIndex((r) => norm(r?.[0]) === DEPT_KEY_HEADER);
  if (headerIdx < 0) return { rows: [], dateKeys: [], skippedRows: 0, problems: ["Baris judul tidak ditemukan: kolom A harus bernama \"Kode Bagian\". Pakai berkas hasil ekspor aplikasi ini."] };
  const header = aoa[headerIdx];
  const dateCols: { col: number; dateKey: string }[] = [];
  const seen = new Set<string>();
  for (let c = 1; c < header.length; c++) {
    const k = toDateKey(header[c]);
    if (!k) continue;
    if (seen.has(k)) { problems.push(`Kolom tanggal ${k} muncul lebih dari sekali; hanya yang pertama dipakai.`); continue; }
    seen.add(k); dateCols.push({ col: c, dateKey: k });
  }
  if (!dateCols.length) return { rows: [], dateKeys: [], skippedRows: 0, problems: [...problems, "Tidak ada kolom tanggal pada baris judul. Judul tanggal harus berbentuk 2026-12-01."] };

  const rows: ParsedDeptRow[] = [];
  const keys = new Set<string>();
  let skippedRows = 0;
  for (let r = headerIdx + 1; r < aoa.length; r++) {
    const line = aoa[r] ?? [];
    const key = String(line[0] ?? "").trim();
    if (!key) { if (line.some((x) => x !== null && x !== undefined && String(x).trim() !== "")) skippedRows++; continue; }
    if (keys.has(key)) { problems.push(`Kode bagian ${key} muncul lebih dari sekali (baris ${r + 1}); baris tersebut diabaikan.`); skippedRows++; continue; }
    keys.add(key);
    const cells: ParsedCell[] = [];
    for (const { col, dateKey } of dateCols) {
      const code = normalize(line[col]);
      if (code !== undefined) cells.push({ dateKey, code });
    }
    rows.push({ key, cells });
  }
  return { rows, dateKeys: dateCols.map((d) => d.dateKey), skippedRows, problems };
}

/** Membaca lembar pengecualian karyawan (NIP, Nama, Tanggal, Kode). */
export function parseExceptionAoA(aoa: unknown[][], normalize: Normalize): ParseResult<ParsedException> {
  const problems: string[] = [];
  const headerIdx = aoa.slice(0, 15).findIndex((r) => norm(r?.[0]) === "NIP" && norm(r?.[2]) === "TANGGAL");
  if (headerIdx < 0) return { rows: [], dateKeys: [], skippedRows: 0, problems: ["Lembar Pengecualian: judul NIP | Nama | Tanggal | Kode tidak ditemukan."] };
  const rows: ParsedException[] = [];
  const seen = new Set<string>();
  let skippedRows = 0;
  for (let r = headerIdx + 1; r < aoa.length; r++) {
    const line = aoa[r] ?? [];
    const nip = String(line[0] ?? "").trim();
    const code = normalize(line[3]);
    if (!nip && !String(line[2] ?? "").trim() && code === undefined) continue; // baris kosong
    const dateKey = toDateKey(line[2]);
    if (!nip || !dateKey) { skippedRows++; problems.push(`Pengecualian baris ${r + 1}: NIP atau tanggal tidak valid; dilewati.`); continue; }
    if (code === undefined) { skippedRows++; continue; } // kode kosong = tidak ada perubahan
    const k = `${nip}|${dateKey}`;
    if (seen.has(k)) { problems.push(`Pengecualian ${nip} tanggal ${dateKey} muncul lebih dari sekali; yang kedua diabaikan.`); skippedRows++; continue; }
    seen.add(k);
    rows.push({ nip, dateKey, code });
  }
  return { rows, dateKeys: [], skippedRows, problems };
}
