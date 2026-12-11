import test from "node:test";
import assert from "node:assert/strict";
import { parseEmployeeRow } from "../convex/employeeImport.ts";

const base = { NIP: "KRY001", "Nama Karyawan": "Andi", "Tanggal Masuk": "06/01/2025", "Status PPh21": "TK/0", Aktif: "YA" };

test("semua kolom form manual terbaca", () => {
  const { data, departmentCode } = parseEmployeeRow({ ...base, "Kode Bagian": "100100", Grade: "80", "Jenis Kontrak": "pkwt", "Jenis Kelamin": "Perempuan", "Kejadian Kepegawaian": "Kontrak habis", "No BPJS Kesehatan": "0001" });
  assert.equal(departmentCode, "100100");
  assert.deepEqual([data.grade, data.contractType, data.gender, data.contractEvent, data.bpjsKesNumber], [80, "PKWT", "P", "kontrak_habis", "0001"]);
  assert.equal(data.joinDate, Date.UTC(2025, 0, 6));
});

test("nilai salah ditolak", () => {
  for (const bad of [{ Grade: "8.5" }, { "Jenis Kelamin": "X" }, { "Tanggal Lahir": "31/02/2000" }, { "Tanggal Keluar": "2024-01-01" }])
    assert.throws(() => parseEmployeeRow({ ...base, ...bad }));
});
