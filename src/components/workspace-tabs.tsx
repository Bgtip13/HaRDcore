"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { resolveLabel } from "@/lib/nav";

type Tab = { href: string; label: string };
const KEY = "hardcore.tabs.v1";
const HOME: Tab = { href: "/", label: "Dashboard" };
const MAX_TABS = 10;

function load(): Tab[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Tab[]) : [];
    const clean = parsed.filter((t) => t && typeof t.href === "string" && typeof t.label === "string");
    return clean.length ? clean : [HOME];
  } catch { return [HOME]; }
}

/**
 * Tab kerja multi-halaman ala Accurate Online: setiap halaman yang dibuka menjadi tab,
 * bisa ditutup, dan tab aktif diberi warna aksen. Tab tersimpan per sesi browser.
 * Catatan: tiap tab adalah rute Next.js; state formulir yang belum disimpan tidak dipertahankan
 * saat berpindah tab.
 */
export function WorkspaceTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const [tabs, setTabs] = useState<Tab[]>([HOME]);
  const ready = useRef(false);

  useEffect(() => { setTabs(load()); ready.current = true; }, []);

  useEffect(() => {
    if (!ready.current) return;
    setTabs((cur) => {
      if (cur.some((t) => t.href === pathname)) return cur;
      const next = [...cur, { href: pathname, label: resolveLabel(pathname) }];
      // Buang tab non-aktif tertua bila terlalu banyak (Dashboard tidak pernah dibuang).
      while (next.length > MAX_TABS) { const i = next.findIndex((t) => t.href !== "/" && t.href !== pathname); if (i < 0) break; next.splice(i, 1); }
      return next;
    });
  }, [pathname]);

  useEffect(() => {
    if (!ready.current) return;
    try { sessionStorage.setItem(KEY, JSON.stringify(tabs)); } catch { /* storage penuh/diblokir: abaikan */ }
  }, [tabs]);

  function close(href: string) {
    const idx = tabs.findIndex((t) => t.href === href);
    const next = tabs.filter((t) => t.href !== href);
    setTabs(next.length ? next : [HOME]);
    if (href === pathname) router.push((next[idx] ?? next[idx - 1] ?? HOME).href);
  }

  return (
    <div className="tabstrip" role="tablist" aria-label="Halaman terbuka">
      {tabs.map((t) => {
        const on = t.href === pathname;
        return (
          <div key={t.href} className={`ws-tab ${on ? "on" : ""}`} role="presentation">
            <Link href={t.href} role="tab" aria-selected={on} className="ws-tab-link" onAuxClick={(e) => { if (e.button === 1 && t.href !== "/") { e.preventDefault(); close(t.href); } }}>{t.label}</Link>
            {t.href !== "/" && <button type="button" className="ws-tab-x" aria-label={`Tutup tab ${t.label}`} onClick={() => close(t.href)}><X size={13} strokeWidth={2.4} /></button>}
          </div>
        );
      })}
    </div>
  );
}
