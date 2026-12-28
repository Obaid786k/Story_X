import { Suspense, type ReactNode } from "react";
import { Shell, Splash } from "@/components/Shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Splash />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
