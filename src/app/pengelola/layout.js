import RoleGuard from '@/components/RoleGuard';
import PengelolaShell from '@/components/pengelola/PengelolaShell';

export default function PengelolaLayout({ children }) {
  return (
    <RoleGuard role="pengelola">
      <PengelolaShell>{children}</PengelolaShell>
    </RoleGuard>
  );
}
