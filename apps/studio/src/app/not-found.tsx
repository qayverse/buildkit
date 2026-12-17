import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { State } from "./controls";
import { Brand } from "./shared";

export default function NotFound() {
  return (
    <main className="empty">
      <Brand />
      <State
        title="Page not found"
        detail="The page you requested does not exist or may have been moved."
      >
        <Link className="bk-button solid" href="/">
          <ArrowLeft />
          Back to dashboard
        </Link>
      </State>
    </main>
  );
}
