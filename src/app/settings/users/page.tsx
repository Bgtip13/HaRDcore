"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Copy, ShieldCheck } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { askConfirm, notify } from "@/lib/dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { FormActions, FormRow, FormSection } from "@/components/ui/form-parts";
import { FilterBar, FilterChip, ListToolbar, SubTabs } from "@/components/ui/list-parts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Member = { membership: { _id: string; role: string; isActive: boolean }; user?: { email?: string; name?: string } | null };
type Role = "hrd" | "finance" | "viewer";
const ROLE: Record<string, string> = { owner: "Owner", hrd: "HRD", finance: "Finance", viewer: "Viewer" };

export default function UserAdminPage() {
  const members = useQuery(api.users.listMembers, {}) as Member[] | undefined;
  const createInvite = useMutation(api.users.createInvite);
  const setActive = useMutation(api.users.setMemberActive);

  const [mode, setMode] = useState<"list" | "form">("list");
  const [search, setSearch] = useState("");
  const [fRole, setFRole] = useState("");
  const [fActive, setFActive] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("hrd");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members?.filter((m) => (!fRole || m.membership.role === fRole) && (!fActive || (fActive === "1") === m.membership.isActive) && (!q || (m.user?.email ?? "").toLowerCase().includes(q) || (m.user?.name ?? "").toLowerCase().includes(q)));
  }, [members, search, fRole, fActive]);
  const filtersOn = !!(fRole || fActive);

  async function toggle(m: Member) {
    const to = !m.membership.isActive;
    if (!(await askConfirm(`${to ? "Aktifkan" : "Nonaktifkan"} akses ${m.user?.email ?? "pengguna ini"}?`, { confirmLabel: to ? "Aktifkan" : "Nonaktifkan", danger: !to }))) return;
    try { await setActive({ membershipId: m.membership._id as any, isActive: to }); notify(to ? "Akses diaktifkan." : "Akses dinonaktifkan.", "success"); } catch (e) { notify(e instanceof Error ? e.message : "Gagal mengubah status"); }
  }
  async function invite() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError("Masukkan alamat email yang valid."); return; }
    setBusy(true); setError("");
    try { const r = await createInvite({ email: email.trim(), role }); setToken(r.token); setEmail(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Gagal membuat undangan"); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(`${location.origin}/accept-invite?token=${token}`); notify("Tautan undangan disalin.", "success"); }
    catch { notify("Tidak dapat menyalin otomatis. Salin token secara manual."); }
  }

  const columns: Column<Member>[] = [
    { key: "email", header: "Email / Pengguna", value: (m) => m.user?.email ?? "Akun pengguna", render: (m) => <b className="cell-strong">{m.user?.email ?? "Akun pengguna"}</b> },
    { key: "name", header: "Nama", value: (m) => m.user?.name },
    { key: "role", header: "Peran", value: (m) => ROLE[m.membership.role] ?? m.membership.role, width: 130 },
    { key: "active", header: "Status", value: (m) => (m.membership.isActive ? "Aktif" : "Nonaktif"), render: (m) => <span className={`status-text ${m.membership.isActive ? "ok" : "off"}`}>{m.membership.isActive ? "Aktif" : "Nonaktif"}</span>, width: 120 },
    { key: "act", header: "", sortable: false, width: 140, render: (m) => m.membership.role !== "owner" ? <button className="table-action" onClick={() => toggle(m)}>{m.membership.isActive ? "Nonaktifkan" : "Aktifkan"}</button> : <span className="muted-text">Owner</span> },
  ];

  return (
    <main className="content flush">
      <SubTabs mode={mode} onList={() => { setMode("list"); setToken(""); }} formLabel="Undang Pengguna" />
      {mode === "list" ? (
        <>
          <FilterBar active={filtersOn} onReset={() => { setFRole(""); setFActive(""); }}>
            <FilterChip label="Peran" value={fRole} onChange={setFRole} options={[{ value: "", label: "Semua" }, ...Object.entries(ROLE).map(([value, label]) => ({ value, label }))]} />
            <FilterChip label="Status" value={fActive} onChange={setFActive} options={[{ value: "", label: "Semua" }, { value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
            <span className="filter-hint">Akun owner tidak dapat dinonaktifkan dari halaman ini.</span>
          </FilterBar>
          <ListToolbar onAdd={() => { setError(""); setToken(""); setMode("form"); }} addLabel="Undang pengguna" search={search} onSearch={setSearch} searchPlaceholder="Cari email atau nama" count={rows?.length} />
          <DataTable columns={columns} rows={rows} rowKey={(m) => m.membership._id} emptyText={filtersOn || search ? "Tidak ada anggota yang cocok." : "Belum ada anggota lain."} />
        </>
      ) : (
        <form className="record-form" onSubmit={(e) => { e.preventDefault(); void invite(); }} noValidate>
          <FormActions onSave={() => void invite()} onCancel={() => { setMode("list"); setToken(""); }} saving={busy} error={error} saveLabel="Buat undangan" />
          <FormSection title="Undangan">
            <FormRow label="Email" required hint="Undangan berlaku 7 hari dan hanya dapat digunakan oleh email ini."><input className="finput" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@perusahaan.com" autoFocus /></FormRow>
            <FormRow label="Peran" required><select className="finput" value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="hrd">HRD</option><option value="finance">Finance</option><option value="viewer">Viewer</option></select></FormRow>
          </FormSection>
          {token && (
            <div className="invite-token" role="status">
              <b><ShieldCheck size={15} style={{ verticalAlign: -3 }} /> Undangan berhasil dibuat</b>
              <code>{token}</code>
              <button type="button" onClick={copy}><Copy size={14} /> Salin tautan undangan</button>
              <small>Kirim tautan ini kepada pengguna yang diundang. Token hanya ditampilkan sekali.</small>
            </div>
          )}
        </form>
      )}
    </main>
  );
}
