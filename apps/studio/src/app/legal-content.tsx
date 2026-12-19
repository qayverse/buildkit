import { Brand } from "./brand";
import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="legal-page">
      <Brand />
      <h1>{title}</h1>
      <p className="legal-review">
        Review draft. Operator details, contact information and applicable terms
        require owner approval before public launch.
      </p>
      {children}
      <nav aria-label="Legal information">
        <Link href="/terms">Terms of service</Link>
        {" · "}
        <Link href="/privacy">Privacy notice</Link>
        {" · "}
        <Link href="/sign-in">Sign in</Link>
      </nav>
    </main>
  );
}
