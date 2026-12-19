import { Access } from "./access";
import { settings } from "../auth/server";
import { Brand } from "../shared";
import Link from "next/link";
import "./sign-in.css";
export function AccessShell({
  step,
  returnTo,
}: {
  step?: string;
  returnTo?: string;
}) {
  return (
    <main className="auth-shell">
      <section className="auth-aside" aria-label="BuildKit Studio">
        <Brand />
        <div>
          <h2>
            Your expertise.
            <br />
            <em>Interactive tools.</em>
          </h2>
          <p>
            Turn your rates and recommendations into tools your customers can
            use.
          </p>
        </div>
      </section>
      <section className="auth-main" aria-labelledby="sign-in-title">
        <div className="auth-card">
          <div className="mobile-brand">
            <Brand />
          </div>

          <Access
            key={step}
            start={step}
            returnTo={returnTo}
            enabled={Boolean(settings())}
          />
          <nav className="auth-legal" aria-label="Legal information">
            <Link href="/terms">Terms</Link>
            <span aria-hidden="true"> · </span>
            <Link href="/privacy">Privacy</Link>
          </nav>
        </div>
      </section>
    </main>
  );
}
