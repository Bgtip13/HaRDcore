"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { ChevronDown, CircleHelp, Info, LogOut, Search, X } from "lucide-react";
import { AppFooter, NbLogo } from "@/components/brand";
import { WorkspaceTabs } from "@/components/workspace-tabs";
import { ALL_NAV_ITEMS, NAV_GROUPS, groupOf } from "@/lib/nav";

const ROLE_LABEL: Record<string, string> = { owner: "Owner", hrd: "HRD", finance: "Finance", viewer: "Viewer" };

export function DashboardShell({ children }: { children: React.ReactNode; active?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useAuthActions();
  const workspace = useQuery(api.companies.current, {});
  const [openId, setOpenId] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);
  const [term, setTerm] = useState("");
  const [cursor, setCursor] = useState(0);
  const [userMenu, setUserMenu] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // Reset panel & progress bar setelah halaman berpindah (juga untuk tombol back/forward).
  if (prevPath !== pathname) { setPrevPath(pathname); setNavigating(false); setOpenId(null); setUserMenu(false); }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpenId(null); setUserMenu(false); }
      // Pintasan pencarian menu: Ctrl/Cmd+K atau "/" di luar kolom input.
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) { e.preventDefault(); searchRef.current?.focus(); }
    };
    const onDown = (e: MouseEvent) => { if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenu(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); };
  }, []);

  const companyName: string = workspace?.company.name ?? "HaRDcore";
  const role = ROLE_LABEL[workspace?.role ?? "viewer"] ?? "Viewer";
  const initials = companyName.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase();
  const activeGroup = groupOf(pathname);
  const openGroup = NAV_GROUPS.find((g) => g.id === openId);
  const activeHref = ALL_NAV_ITEMS.find((i) => i.href === pathname)?.href ?? (pathname.startsWith("/payslips/") ? "/payslips" : pathname.startsWith("/payroll/") ? "/payroll" : "");
  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    return q ? ALL_NAV_ITEMS.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 7) : [];
  }, [term]);

  const go = (href: string) => { setTerm(""); setCursor(0); setOpenId(null); setUserMenu(false); if (href !== pathname) { setNavigating(true); router.push(href); } };
  async function logout() { await signOut(); router.replace("/login"); }

  return (
    <div className="app-shell">
      {navigating && <div className="route-progress" aria-hidden="true" />}
      <a href="#konten" className="skip-link">Lewati ke konten</a>

      <header className="topbar">
        <Link href="/" className="top-brand" aria-label="HaRDcore - beranda">
          <span className="brand-mark">H</span>
          <span className="top-brand-name">HaRDcore</span>
        </Link>
        <div className="top-search" role="search">
          <Search size={15} />
          <input ref={searchRef} value={term} onChange={(e) => { setTerm(e.target.value); setCursor(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, matches.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
              else if (e.key === "Enter" && matches[cursor]) go(matches[cursor].href);
              else if (e.key === "Escape") { setTerm(""); searchRef.current?.blur(); }
            }}
            placeholder="Cari menu…  ( / )" aria-label="Cari menu" role="combobox" aria-expanded={matches.length > 0} aria-controls="menu-results" />
          {matches.length > 0 && (
            <ul id="menu-results" className="search-results" role="listbox">
              {matches.map((m, i) => <li key={m.name} role="option" aria-selected={i === cursor}><button className={i === cursor ? "hot" : ""} onMouseEnter={() => setCursor(i)} onClick={() => go(m.href)}><m.icon size={15} />{m.name}</button></li>)}
            </ul>
          )}
        </div>
        <div className="top-actions">
          <Link href="/settings/about" className="top-icon" aria-label="Bantuan & tentang aplikasi" data-tip="Bantuan"><CircleHelp size={20} strokeWidth={1.8} /></Link>
          <div className="user-menu" ref={userRef}>
            <button type="button" className="top-user-btn" aria-haspopup="menu" aria-expanded={userMenu} onClick={() => setUserMenu((v) => !v)}>
              <span className="top-user"><b>{companyName}</b><small>{role}</small></span>
              <span className="avatar">{initials}</span>
              <ChevronDown size={16} />
            </button>
            {userMenu && (
              <div className="user-pop" role="menu">
                <div className="user-pop-head"><b>{companyName}</b><small>Masuk sebagai {role}</small></div>
                <Link href="/settings/about" role="menuitem" onClick={() => setUserMenu(false)}><Info size={15} />Tentang aplikasi</Link>
                <button type="button" role="menuitem" onClick={logout}><LogOut size={15} />Keluar</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="app-body">
        <nav className="rail" aria-label="Navigasi utama">
          {NAV_GROUPS.map((g) => (
            <button key={g.id} type="button" className={`rail-btn ${activeGroup === g.id ? "active" : ""} ${openId === g.id ? "open" : ""}`} data-tip={g.label} aria-label={g.label} aria-expanded={openId === g.id} onClick={() => (g.direct ? go(g.direct) : setOpenId(openId === g.id ? null : g.id))}>
              <g.icon size={22} strokeWidth={1.7} />
              <span className="rail-label">{g.label}</span>
            </button>
          ))}
          <div className="rail-spacer" />
          <div className="rail-credit" data-tip="Dikembangkan oleh NB Projects"><NbLogo size={30} /></div>
        </nav>

        {/* Halaman memiliki <main> sendiri; pembungkus ini sengaja bukan landmark agar tidak ada <main> bersarang. */}
        <div className="main-area" id="konten">
          <WorkspaceTabs />
          <div key={pathname} className="page-body page-enter">{children}</div>
          <AppFooter />
        </div>
      </div>

      {openGroup && (
        <>
          <div className="flyout-scrim" onClick={() => setOpenId(null)} />
          <section className="flyout" role="dialog" aria-label={`Menu ${openGroup.label}`}>
            <div className="flyout-head">
              <h2>{openGroup.label}</h2>
              <button type="button" className="icon-button flyout-close" aria-label="Tutup menu" onClick={() => setOpenId(null)}><X size={16} /></button>
            </div>
            <div className="flyout-line" />
            <div className="tile-grid">
              {openGroup.items.map(({ name, icon: Icon, href, tone }, i) => (
                <Link key={name} href={href} prefetch className={`tile tone-${tone} ${activeHref === href ? "current" : ""}`} style={{ animationDelay: `${i * 28}ms` }} onClick={() => { if (href !== pathname) setNavigating(true); setOpenId(null); }} aria-current={activeHref === href ? "page" : undefined}>
                  <Icon size={36} strokeWidth={1.5} />
                  <span>{name}</span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
