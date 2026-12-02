import RoleGuard from '@/components/RoleGuard';
import SyncProvider from '@/components/SyncProvider';
import AdminShell from '@/components/admin/AdminShell';

export default function AdminLayout({ children }) {
  return (
    <RoleGuard role="admin">
      <SyncProvider>
        <AdminShell>{children}</AdminShell>
      </SyncProvider>
    </RoleGuard>
  );
}
