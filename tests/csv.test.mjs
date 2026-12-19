import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, toCsv } from '../src/lib/csv.ts';

test('angka negatif (refund PPh 21) tidak diubah menjadi teks berapostrof', () => {
  assert.equal(csvCell(-1500000), '-1500000');
  assert.equal(csvCell(0), '0');
});

test('teks berawalan rumus dinetralkan', () => {
  assert.equal(csvCell('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(csvCell('+62812'), "'+62812");
  assert.equal(csvCell('-cmd'), "'-cmd");
  assert.equal(csvCell('@x'), "'@x");
});

test('kutip, koma, titik koma, dan baris baru dibungkus dengan benar', () => {
  assert.equal(csvCell('Toko "Maju", Jogja'), '"Toko ""Maju"", Jogja"');
  assert.equal(csvCell('a;b'), '"a;b"');
  assert.equal(csvCell('baris1\nbaris2'), '"baris1\nbaris2"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(true), 'true');
});

test('tanggal dan teks biasa tidak diberi apostrof', () => {
  assert.equal(csvCell('2026-12-15'), '2026-12-15');
  assert.equal(csvCell('Budi Santoso'), 'Budi Santoso');
});

test('toCsv melewati kolom aksi dan kolom tanpa value', () => {
  const cols = [
    { header: 'Nama', value: (r) => r.n },
    { header: 'Saldo', value: (r) => r.s },
    { header: 'Aksi', noExport: true, value: () => 'x' },
    { header: 'Tanpa value' },
  ];
  assert.equal(toCsv(cols, [{ n: 'Ani', s: -5 }, { n: '=1+1', s: 10 }]), "Nama,Saldo\r\nAni,-5\r\n'=1+1,10");
});
