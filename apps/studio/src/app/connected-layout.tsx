import { Suspense, type ReactNode } from "react";
import { StudioFeedback } from "./feedback";
import { WorkspaceNavigation } from "./workspace-navigation";

export default function ConnectedLayout({ children }: { children: ReactNode }) {
  return (
    <StudioFeedback>
      <Suspense fallback={null}>
        <WorkspaceNavigation />
      </Suspense>
      {children}
    </StudioFeedback>
  );
}
