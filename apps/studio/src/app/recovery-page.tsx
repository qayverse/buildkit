import Link from "next/link";
import { ArrowLeft, RotateCw } from "lucide-react";
import { Button } from "./controls";
import { Brand } from "./shared";
import styles from "./recovery.module.css";

export function RecoveryPage({ retry }: { retry?: () => void }) {
  return (
    <main className={styles.screen}>
      <Brand />
      <section className={styles.message} aria-labelledby="recovery-title">
        {retry ? (
          <svg
            viewBox="0 0 220 160"
            className={styles.cloud}
            aria-hidden="true"
          >
            <defs>
              <clipPath id="cloud">
                <path d="M55 124a39 39 0 0 1 -1 -78A57 57 0 0 1 162 53a36 36 0 1 1 5 71Z" />
              </clipPath>
            </defs>
            <image
              href="/horizon.svg"
              width="220"
              height="125"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#cloud)"
            />
            <path
              d="M116 71 83 119h23l-8 34 40-50h-26l11-32Z"
              fill="var(--purple)"
              stroke="var(--bg)"
              strokeWidth="6"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <div className={styles.code} aria-hidden="true">
            404
          </div>
        )}
        <div role={retry ? "alert" : undefined}>
          <h1 id="recovery-title">
            {retry ? "We couldn’t load this page" : "Page not found"}
          </h1>
          <p>
            {retry
              ? "Try again in a moment. If the problem continues, return to your dashboard."
              : "This link may be out of date. Check the address or find your tools on the dashboard."}
          </p>
        </div>
        <div className={styles.actions}>
          {retry && (
            <Button onClick={retry}>
              <RotateCw aria-hidden="true" />
              Try again
            </Button>
          )}
          <Link
            href="/"
            className={retry ? "bk-button outline" : "bk-button solid"}
          >
            {!retry && <ArrowLeft aria-hidden="true" />}
            Back to dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}
