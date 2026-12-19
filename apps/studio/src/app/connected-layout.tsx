import { Suspense, type ReactNode } from "react";
import { StudioFeedback } from "./feedback";
import { AppShell } from "./workspace-navigation";

export default function ConnectedLayout({ children }: { children: ReactNode }) {
  return (
    <StudioFeedback>
      <Suspense fallback={children}>
        <AppShell>{children}</AppShell>
      </Suspense>
    </StudioFeedback>
  );
}
