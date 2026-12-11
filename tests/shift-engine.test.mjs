import test from "node:test";
import assert from "node:assert/strict";
import { rosterFor, monthDays, detectDepartments, scheduledCode, genderFromNrp } from "../convex/shiftEngine.ts";

const row = (pattern, month, slot) => monthDays(month).map((d) => (rosterFor(pattern, d)[slot] ?? []).join("") || ".").join("");

// Baris-baris ini disalin dari jadwal kerja cetak (foto) Okt–Des 2026.
test("4 grup 3 sif cocok dengan jadwal cetak", () => {
  assert.equal(row("4G3S", "2026-10", "P"), "CDDDAAABBBCCCDDDAAABBBCCCDDDAAA");
  assert.equal(row("4G3S", "2026-10", "L"), "DCBADCBADCBADCBADCBADCBADCBADCB");
  assert.equal(row("4G3S", "2026-11", "P"), "BBBCCCDDDAAABBBCCCDDDAAABBBCCC");
  assert.equal(row("4G3S", "2026-11", "L"), "ADCBADCBADCBADCBADCBADCBADCBAD");
  assert.equal(row("4G3S", "2026-12", "L"), "CBADCBADCBADCBADCBADCBADCBADCBA");
});
test("3 grup 3 sif rotasi mingguan", () => {
  assert.equal(row("3G3S", "2026-10", "P"), "AAAABBBBBBBCCCCCCCAAAAAAABBBBBB");
  assert.equal(row("3G3S", "2026-12", "P"), "AAAAAABBBBBBBCCCCCCCAAAAAAABBBB");
});
test("2 grup 2 sif rotasi mingguan", () => {
  assert.equal(row("2G2S", "2026-10", "P"), "BBBBAAAAAAABBBBBBBAAAAAAABBBBBB");
});
test("kode terjadwal & libur", () => {
  assert.equal(scheduledCode("4G3S", "A", "2026-12-04"), "F");
  assert.equal(scheduledCode("4G3S", "C", "2026-12-01"), "X");
  assert.equal(scheduledCode("DAY", undefined, "2026-12-06"), "X");
  assert.equal(scheduledCode("3G3S", "A", "2026-12-25", { dateKey: "2026-12-25" }), "Z");
  assert.equal(scheduledCode("DAY", undefined, "2026-11-06", { dateKey: "2026-11-06", attendanceCode: "J" }), "J");
});
test("deteksi pola dari nama bagian", () => {
  const m = detectDepartments(["SPINNING 2ND A","SPINNING 2ND B","SPINNING 2ND C","SPINNING 2ND D","SPINNING 2ND DAY","DRAWING 3RD A","DRAWING 3RD B","DRAWING 3RD C","DYEING A","DYEING B","BOILER  DYEING A","BOILER  DYEING B","BOILER  DYEING C","BOILER  DYEING D","GENERAL OFFICE","LOGISTIC","LABORAT 2ND  A"]);
  assert.deepEqual([m.get("SPINNING 2ND D").pattern, m.get("SPINNING 2ND D").group], ["4G3S","D"]);
  assert.equal(m.get("SPINNING 2ND DAY").pattern, "DAY");
  assert.equal(m.get("DRAWING 3RD B").pattern, "3G3S");
  assert.equal(m.get("DYEING A").pattern, "2G2S");
  assert.equal(m.get("BOILER  DYEING C").pattern, "4G3S");
  assert.equal(m.get("LOGISTIC").pattern, "DAY");
  assert.equal(m.get("LABORAT 2ND  A").pattern, "4G3S");
  assert.equal(genderFromNrp("911622"), "P"); assert.equal(genderFromNrp("A20001"), "L");
});
