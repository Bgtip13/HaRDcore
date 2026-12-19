import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCode, planCell } from '../convex/scheduleLogic.ts';
import { buildDeptAoA, buildExceptionAoA, parseDeptAoA, parseExceptionAoA, toDateKey } from '../src/lib/schedule-grid.ts';

test('normalizeCode: kosong = tidak berubah, penanda = kembali otomatis, selain itu huruf besar', () => {
  assert.equal(normalizeCode(undefined), undefined);
  assert.equal(normalizeCode(null), undefined);
  assert.equal(normalizeCode('   '), undefined);
  assert.equal(normalizeCode(' ch '), 'CH');
  for (const w of ['-', 'auto', 'Otomatis', 'RESET']) assert.equal(normalizeCode(w), null);
  assert.equal(normalizeCode(5), '5');
});

test('planCell: perubahan yang sama dengan jadwal otomatis tidak disimpan', () => {
  assert.deepEqual(planCell('F', undefined, 'F'), { action: 'none' });
  assert.deepEqual(planCell('F', 'E', 'F'), { action: 'delete' }); // dikembalikan ke otomatis
});

test('planCell: perubahan nyata disimpan atau ditimpa; yang sama dilewati', () => {
  assert.deepEqual(planCell('F', undefined, 'E'), { action: 'set', code: 'E' });
  assert.deepEqual(planCell('F', 'E', 'M'), { action: 'set', code: 'M' });
  assert.deepEqual(planCell('F', 'E', 'E'), { action: 'none' });
});

test('planCell: undefined = tidak diubah, null = hapus perubahan bila ada', () => {
  assert.deepEqual(planCell('F', 'E', undefined), { action: 'none' });
  assert.deepEqual(planCell('F', 'E', null), { action: 'delete' });
  assert.deepEqual(planCell('F', undefined, null), { action: 'none' });
});

test('planCell: karyawan tanpa jadwal otomatis (default null) tetap bisa diberi kode', () => {
  assert.deepEqual(planCell(null, undefined, 'P'), { action: 'set', code: 'P' });
  assert.deepEqual(planCell(null, 'P', 'P'), { action: 'none' });
});

test('toDateKey: ISO, dd/mm/yyyy, nomor seri Excel, dan tanggal mustahil', () => {
  assert.equal(toDateKey('2026-12-01'), '2026-12-01');
  assert.equal(toDateKey(' 2026-2-3 '), '2026-02-03');
  assert.equal(toDateKey('01/12/2026'), '2026-12-01');
  assert.equal(toDateKey(46357), '2026-12-01'); // 2026-01-01 = 46023, jadi 1 Desember = 46023 + 334
  assert.equal(toDateKey('2026-02-30'), null);
  assert.equal(toDateKey('31/04/2026'), null);
  assert.equal(toDateKey('Nama'), null);
  assert.equal(toDateKey(12), null);
});

const normalize = normalizeCode;
const D = ['2026-12-01', '2026-12-02', '2026-12-03'];
const head = ['Kode Bagian', 'Nama Bagian', 'PT/Area', 'Pola', 'Grup', 'Karyawan'];

test('buildDeptAoA lalu parseDeptAoA: pulang-pergi tanpa kehilangan data', () => {
  const aoa = buildDeptAoA(D, [{ code: '124010', name: 'SPINNING A', plant: 'PT 2', pattern: '4G3S', group: 'A', employeeCount: 120, codes: ['F', 'E', 'X'] }]);
  assert.deepEqual(aoa[0], [...head, ...D]);
  const r = parseDeptAoA(aoa, normalize);
  assert.deepEqual(r.dateKeys, D);
  assert.deepEqual(r.rows, [{ key: '124010', cells: [{ dateKey: D[0], code: 'F' }, { dateKey: D[1], code: 'E' }, { dateKey: D[2], code: 'X' }] }]);
  assert.deepEqual(r.problems, []);
});

test('parseDeptAoA: judul boleh di bawah baris keterangan; kode bagian numerik; kosong dilewati; penanda jadi null', () => {
  const aoa = [['Jadwal Desember'], [], ['kode bagian', 'Nama', 'PT', 'Pola', 'Grup', 'Karyawan', ...D], [124010, 'X', '', '', '', 5, ' m ', '', '-']];
  const r = parseDeptAoA(aoa, normalize);
  assert.deepEqual(r.rows, [{ key: '124010', cells: [{ dateKey: D[0], code: 'M' }, { dateKey: D[2], code: null }] }]);
});

test('parseDeptAoA: kode bagian ganda diabaikan, baris tanpa kode berisi data dihitung dilewati', () => {
  const aoa = [[...head, D[0]], ['1', 'A', '', '', '', 1, 'F'], ['1', 'A lagi', '', '', '', 1, 'E'], ['', 'Tanpa kode', '', '', '', 1, 'F'], ['', '', '', '', '', '', '']];
  const r = parseDeptAoA(aoa, normalize);
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].cells[0].code, 'F');
  assert.equal(r.skippedRows, 2); assert.equal(r.problems.length, 1);
});

test('parseDeptAoA: berkas tanpa judul atau tanpa kolom tanggal ditolak dengan pesan jelas', () => {
  assert.match(parseDeptAoA([['Nama', 'X']], normalize).problems[0], /Kode Bagian/);
  assert.match(parseDeptAoA([[...head, 'Senin']], normalize).problems[0], /kolom tanggal/);
});

test('buildExceptionAoA lalu parseExceptionAoA: pulang-pergi; "-" menghapus; kode kosong dilewati; ganda diabaikan', () => {
  const aoa = buildExceptionAoA([{ nip: '001', fullName: 'Ani', dateKey: '2026-12-05', code: 'CH' }]);
  assert.deepEqual(aoa[0], ['NIP', 'Nama', 'Tanggal', 'Kode']);
  assert.deepEqual(parseExceptionAoA(aoa, normalize).rows, [{ nip: '001', dateKey: '2026-12-05', code: 'CH' }]);
  const r = parseExceptionAoA([['NIP', 'Nama', 'Tanggal', 'Kode'], ['001', '', '05/12/2026', '-'], ['002', '', '2026-12-06', ''], ['001', '', '2026-12-05', 'E'], ['001', '', '2026-12-05', 'F'], ['', '', '', ''], ['003', '', 'bukan tanggal', 'F']], normalize);
  assert.deepEqual(r.rows.map((x) => `${x.nip}|${x.dateKey}|${x.code}`), ['001|2026-12-05|null', ]);
  assert.ok(r.problems.length >= 2);
});

test('parseExceptionAoA: tanpa judul yang benar ditolak', () => {
  assert.match(parseExceptionAoA([['Nama', 'X']], normalize).problems[0], /Pengecualian/);
});
