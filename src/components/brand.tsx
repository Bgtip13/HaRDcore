import Image from "next/image";

export const APP_NAME = "HaRDcore";
export const APP_VERSION = "1.2.0";
export const VENDOR = "NB Projects";

/** Logo NB Projects sebagai watermark/kredit pengembang. */
export function NbLogo({ size = 28 }: { size?: number }) {
  return <Image src="/nb-projects.png" alt="NB Projects" width={size} height={size} className="nb-logo" priority={false} />;
}

/** Kredit pengembang: dipakai di sidebar, login, footer, slip gaji, dan halaman info. */
export function NbCredit({ variant = "inline" }: { variant?: "inline" | "stacked" | "sidebar" }) {
  return (
    <div className={`nb-credit nb-credit-${variant}`}>
      <NbLogo size={variant === "stacked" ? 44 : 26} />
      <span>
        <small>Dikembangkan oleh</small>
        <b>{VENDOR}</b>
      </span>
    </div>
  );
}

export function AppFooter() {
  return (
    <footer className="app-footer">
      <span>© {new Date().getFullYear()} {APP_NAME} · v{APP_VERSION}</span>
      <NbCredit variant="inline" />
    </footer>
  );
}
