// Menguji convex/schedule.ts terhadap basis data tiruan di memori (tanpa server Convex).
// Berkas sumber disalin ke folder sementara dengan impor ditulis ulang ke stub kecil.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const convexDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'convex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hardcore-schedule-'));
fs.mkdirSync(path.join(tmp, '_generated'));
for (const f of ['schedule', 'scheduleLogic', 'shiftEngine']) {
  const code = fs.readFileSync(path.join(convexDir, `${f}.ts`), 'utf8')
    .replaceAll('from "convex/values"', 'from "./values.ts"').replaceAll('from "./_generated/server"', 'from "./_generated/server.ts"')
    .replaceAll('from "./lib"', 'from "./lib.ts"').replaceAll('from "./shiftEngine"', 'from "./shiftEngine.ts"').replaceAll('from "./scheduleLogic"', 'from "./scheduleLogic.ts"');
  fs.writeFileSync(path.join(tmp, `${f}.ts`), code);
}
fs.writeFileSync(path.join(tmp, 'values.ts'), 'const f = () => ({}); export const v: any = new Proxy({}, { get: () => f });\n');
fs.writeFileSync(path.join(tmp, '_generated', 'server.ts'), 'export const query = (c: any) => c; export const mutation = (c: any) => c;\n');
fs.writeFileSync(path.join(tmp, 'lib.ts'), `export async function requireCompany(ctx: any) { return ctx.auth; }
export function requireRole(role: string, allowed: string[]) { if (!allowed.includes(role)) throw new Error("FORBIDDEN"); }
export function assertDateKey(k: string) { const d = new Date(\`\${k}T00:00:00Z\`); if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(k) || isNaN(+d) || d.toISOString().slice(0,10) !== k) throw new Error("Tanggal kalender tidak valid"); }
`);
const { grid, applyDeptCells, applyEmployeeCells, importDeptGrid, importExceptions, resetMonth, employeesOfDepartment } = await import(pathToFileURL(path.join(tmp, 'schedule.ts')).href);
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

let seq = 0;
function makeDb(seed) {
  const t = JSON.parse(JSON.stringify(seed));
  const q = (table) => {
    const conds = [];
    const b = { eq: (f, x) => (conds.push((r) => r[f] === x), b), gte: (f, x) => (conds.push((r) => r[f] >= x), b), lte: (f, x) => (conds.push((r) => r[f] <= x), b) };
    return { withIndex: (_n, fn) => { fn(b); const rows = () => (t[table] ?? []).filter((r) => conds.every((c) => c(r))); return { collect: async () => rows(), first: async () => rows()[0] ?? null }; } };
  };
  return { t, query: q,
    get: async (id) => Object.values(t).flat().find((r) => r._id === id) ?? null,
    insert: async (table, doc) => { const _id = `${table}:${++seq}`; (t[table] ??= []).push({ _id, ...doc }); return _id; },
    patch: async (id, p) => { Object.assign(Object.values(t).flat().find((r) => r._id === id), p); },
    delete: async (id) => { for (const k of Object.keys(t)) t[k] = t[k].filter((r) => r._id !== id); } };
}
const base = () => ({
  employees: [
    { _id: 'e1', companyId: 'c', nip: '001', fullName: 'Ani', departmentId: 'd1', isActive: true },
    { _id: 'e2', companyId: 'c', nip: '002', fullName: 'Budi', departmentId: 'd1', isActive: true },
    { _id: 'e3', companyId: 'c', nip: '003', fullName: 'Citra', departmentId: 'd2', isActive: true },
    { _id: 'e4', companyId: 'c', nip: '004', fullName: 'Nonaktif', departmentId: 'd1', isActive: false },
    { _id: 'e5', companyId: 'c', nip: '005', fullName: 'Tanpa Bagian', isActive: true },
  ],
  departments: [
    { _id: 'd1', companyId: 'c', code: '100', name: 'SPIN', pattern: 'DAY', isActive: true },
    { _id: 'd2', companyId: 'c', code: '200', name: 'WEAVE', pattern: 'DAY', isActive: true },
    { _id: 'd3', companyId: 'c', code: '300', name: 'KOSONG', pattern: 'DAY', isActive: true }, // tanpa karyawan
  ],
  attendanceCodes: ['P', 'X', 'F', 'E', 'CH', 'Z'].map((code, i) => ({ _id: `code${i}`, companyId: 'c', code, name: code, category: 'work', isActive: true, sortOrder: i })),
  holidays: [], scheduleOverrides: [], attendance: [], auditLogs: [],
  payrollPeriods: [{ _id: 'pp', companyId: 'c', status: 'locked', startDate: Date.parse('2026-11-01T00:00:00+07:00'), endDate: Date.parse('2026-11-30T23:59:59.999+07:00') }],
});
const mk = (role = 'hrd') => { const db = makeDb(base()); return { db, auth: { companyId: 'c', role, userId: 'u' } }; };
const dc = (departmentId, dateKey, code) => ({ departmentId, dateKey, code });
const ec = (employeeId, dateKey, code) => ({ employeeId, dateKey, code });

test('grid: satu baris per bagian aktif berkaryawan (bukan per karyawan); kode otomatis DAY', async () => {
  const g = await grid.handler(mk(), { month: '2026-12' });
  assert.deepEqual(g.rows.map((r) => r.code), ['100', '200']); // 300 tanpa karyawan tidak ikut
  const spin = g.rows[0];
  assert.equal(spin.employeeCount, 2); // karyawan nonaktif tidak dihitung
  assert.equal(spin.defaults[0], 'P'); // 1 Des 2026 = Selasa
  assert.equal(spin.defaults[5], 'X'); // 6 Des 2026 = Minggu
  assert.deepEqual(g.exceptions, []);
});

test('applyDeptCells: ubah, no-op saat sama, kembali otomatis saat sama dengan pola; baris tersimpan di tingkat bagian', async () => {
  const ctx = mk();
  let r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-01', 'ch')] });
  assert.equal(r.set, 1);
  const row = ctx.db.t.scheduleOverrides[0];
  assert.equal(row.code, 'CH'); assert.equal(row.departmentId, 'd1'); assert.equal(row.employeeId, undefined);
  r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-01', 'CH')] });
  assert.equal(r.unchanged, 1); assert.equal(ctx.db.t.scheduleOverrides.length, 1);
  r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-01', 'P')] }); // sama dengan pola
  assert.equal(r.cleared, 1); assert.equal(ctx.db.t.scheduleOverrides.length, 0);
  assert.equal(ctx.db.t.auditLogs.length, 2);
});

test('applyDeptCells: kode tak dikenal, periode terkunci, tanggal ngawur, bagian asing, dan peran viewer ditolak', async () => {
  const ctx = mk();
  ctx.db.t.departments.push({ _id: 'dx', companyId: 'OTHER', code: '999', name: 'ASING', pattern: 'DAY', isActive: true });
  let r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-02', 'ZZ')] });
  assert.match(r.errors[0], /ZZ/);
  r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-11-10', 'F')] });
  assert.match(r.errors[0], /terkunci/);
  r = await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-02-30', 'F')] });
  assert.match(r.errors[0], /tidak valid/);
  r = await applyDeptCells.handler(ctx, { cells: [dc('dx', '2026-12-02', 'F')] });
  assert.match(r.errors[0], /tidak ditemukan/);
  assert.equal(ctx.db.t.scheduleOverrides.length, 0);
  await assert.rejects(applyDeptCells.handler({ ...ctx, auth: { ...ctx.auth, role: 'viewer' } }, { cells: [] }), /FORBIDDEN/);
});

test('pengecualian karyawan: dibanding jadwal efektif bagian, bukan pola mentah', async () => {
  const ctx = mk();
  await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-02', 'F')] }); // bagian: F (pola: P)
  let r = await applyEmployeeCells.handler(ctx, { cells: [ec('e1', '2026-12-02', 'F')] });
  assert.equal(r.unchanged, 1); // sama dengan jadwal bagian → bukan pengecualian
  r = await applyEmployeeCells.handler(ctx, { cells: [ec('e1', '2026-12-02', 'P')] });
  assert.equal(r.set, 1); // berbeda dari bagian (F), meski sama dengan pola (P)
  const g = await grid.handler(ctx, { month: '2026-12' });
  assert.equal(g.exceptions.length, 1);
  assert.deepEqual({ nip: g.exceptions[0].nip, code: g.exceptions[0].code, defaultCode: g.exceptions[0].defaultCode }, { nip: '001', code: 'P', defaultCode: 'F' });
  assert.equal(g.rows[0].exceptionCount, 1);
  r = await applyEmployeeCells.handler(ctx, { cells: [ec('e1', '2026-12-02', 'F')] }); // kini sama dengan bagian → hapus
  assert.equal(r.cleared, 1);
  assert.equal(ctx.db.t.scheduleOverrides.filter((o) => o.employeeId).length, 0);
});

test('pengecualian: karyawan perusahaan lain ditolak; karyawan tanpa bagian dibanding pola null', async () => {
  const ctx = mk();
  ctx.db.t.employees.push({ _id: 'x1', companyId: 'OTHER', nip: '999', fullName: 'Asing', isActive: true });
  const r = await applyEmployeeCells.handler(ctx, { cells: [ec('e5', '2026-12-03', 'P'), ec('x1', '2026-12-03', 'P')] });
  assert.equal(r.set, 1); assert.match(r.errors[0], /tidak ditemukan/);
});

test('employeesOfDepartment: hanya karyawan aktif bagian itu, urut NIP', async () => {
  const list = await employeesOfDepartment.handler(mk(), { departmentId: 'd1' });
  assert.deepEqual(list.map((e) => e.nip), ['001', '002']);
});

test('importDeptGrid: dryRun tidak menulis; impor menulis hanya selisih; kode bagian asing dilaporkan; idempoten', async () => {
  const ctx = mk();
  const rows = [
    { key: '100', cells: [{ dateKey: '2026-12-01', code: 'P' }, { dateKey: '2026-12-02', code: 'F' }, { dateKey: '2026-12-06', code: 'P' }] },
    { key: '200', cells: [{ dateKey: '2026-12-01', code: null }] },
    { key: '999', cells: [{ dateKey: '2026-12-01', code: 'P' }] },
  ];
  const dry = await importDeptGrid.handler(ctx, { dryRun: true, rows });
  assert.equal(ctx.db.t.scheduleOverrides.length, 0);
  assert.equal(dry.set, 2); assert.equal(dry.unchanged, 2); assert.equal(dry.matched, 2); assert.equal(dry.unknownCount, 1);
  const real = await importDeptGrid.handler(ctx, { dryRun: false, rows });
  assert.equal(real.set, 2);
  assert.deepEqual(ctx.db.t.scheduleOverrides.map((o) => `${o.departmentId}|${o.dateKey}|${o.code}`).sort(), ['d1|2026-12-02|F', 'd1|2026-12-06|P']);
  const again = await importDeptGrid.handler(ctx, { dryRun: false, rows });
  assert.equal(again.set + again.cleared, 0);
});

test('importExceptions: tambah, hapus dengan "-", NIP asing dan nonaktif dilaporkan', async () => {
  const ctx = mk();
  const rows = [
    { nip: '001', dateKey: '2026-12-02', code: 'E' },
    { nip: '002', dateKey: '2026-12-02', code: null },
    { nip: '999', dateKey: '2026-12-02', code: 'E' },
    { nip: '004', dateKey: '2026-12-02', code: 'E' },
  ];
  const r = await importExceptions.handler(ctx, { dryRun: false, rows });
  assert.equal(r.set, 1); assert.equal(r.unknownCount, 1); assert.equal(r.inactiveCount, 1);
  assert.deepEqual(ctx.db.t.scheduleOverrides.map((o) => `${o.employeeId}|${o.code}`), ['e1|E']);
  const del = await importExceptions.handler(ctx, { dryRun: false, rows: [{ nip: '001', dateKey: '2026-12-02', code: null }] });
  assert.equal(del.cleared, 1); assert.equal(ctx.db.t.scheduleOverrides.length, 0);
});

test('resetMonth: menghapus perubahan bagian dan pengecualian karyawannya, bukan bagian lain', async () => {
  const ctx = mk();
  await applyDeptCells.handler(ctx, { cells: [dc('d1', '2026-12-02', 'F'), dc('d2', '2026-12-02', 'F')] });
  await applyEmployeeCells.handler(ctx, { cells: [ec('e1', '2026-12-03', 'E'), ec('e3', '2026-12-03', 'E')] });
  const r = await resetMonth.handler(ctx, { month: '2026-12', departmentId: 'd1' });
  assert.equal(r.deleted, 2);
  assert.deepEqual(ctx.db.t.scheduleOverrides.map((o) => o.departmentId ?? o.employeeId).sort(), ['d2', 'e3']);
});
