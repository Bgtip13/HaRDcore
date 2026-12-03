import { LoginPanel } from "@/components/login-panel";
import { NbCredit } from "@/components/brand";

export default function LoginPage() {
  return (
    <main className="login-page">
      <div className="login-stack">
        <LoginPanel />
        <NbCredit variant="stacked" />
      </div>
    </main>
  );
}
