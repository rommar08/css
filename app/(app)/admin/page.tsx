import { AppGate } from "@/components/auth/AppGate";
import { AdminPanel } from "@/components/admin/AdminPanel";

export default function Page() {
  return (
    <AppGate requireAdmin>
      <AdminPanel />
    </AppGate>
  );
}