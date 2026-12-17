"use client";

import { RecoveryPage } from "./recovery-page";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <RecoveryPage retry={retry} />;
}
