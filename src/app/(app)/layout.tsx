import { AppShell } from "@/components/app-shell/app-shell";
import { StatusProvider } from "@/components/app-shell/status-context";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StatusProvider>
      <AppShell>{children}</AppShell>
    </StatusProvider>
  );
}
