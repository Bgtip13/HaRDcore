import test from 'node:test';
import assert from 'node:assert/strict';
import { wibDateKey, wibMonthKey, wibStartOfDay, wibEndOfDay } from '../src/lib/wib.ts';

test('tanggal tersimpan (tengah malam WIB) kembali ke tanggal yang sama', () => {
  for (const key of ['2026-12-15', '2026-01-01', '2026-12-31', '2028-02-29', '2027-03-01']) {
    assert.equal(wibDateKey(wibStartOfDay(key)), key);
    assert.equal(wibDateKey(wibEndOfDay(key)), key);
  }
});

test('regresi: toISOString mentah menggeser tanggal tersimpan mundur sehari', () => {
  const stored = wibStartOfDay('2026-12-15');
  assert.equal(new Date(stored).toISOString().slice(0, 10), '2026-12-14'); // perilaku salah yang dulu dipakai formulir karyawan
  assert.equal(wibDateKey(stored), '2026-12-15');
});

test('dini hari WIB masih dihitung sebagai hari WIB yang sama, bukan hari UTC', () => {
  const lateNightUtc = Date.parse('2026-12-31T20:00:00Z'); // 03:00 WIB, 1 Januari 2027
  assert.equal(wibDateKey(lateNightUtc), '2027-01-01');
  assert.equal(wibMonthKey(lateNightUtc), '2027-01');
  assert.equal(lateNightUtc && new Date(lateNightUtc).toISOString().slice(0, 7), '2026-12'); // versi UTC salah bulan
});

test('batas hari: 16:59 UTC masih hari itu, 17:00 UTC sudah hari berikutnya di WIB', () => {
  assert.equal(wibDateKey(Date.parse('2026-12-14T16:59:59.999Z')), '2026-12-14');
  assert.equal(wibDateKey(Date.parse('2026-12-14T17:00:00.000Z')), '2026-12-15');
});

test('awal dan akhir hari berjarak tepat satu hari kurang satu milidetik', () => {
  assert.equal(wibEndOfDay('2026-12-15') - wibStartOfDay('2026-12-15'), 86_400_000 - 1);
});
