import RoleGuard from '@/components/RoleGuard';
import SyncProvider from '@/components/SyncProvider';
import PetaniShell from '@/components/petani/PetaniShell';

export default function PetaniLayout({ children }) {
  return (
    <RoleGuard role="petani">
      <SyncProvider>
        <PetaniShell>{children}</PetaniShell>
      </SyncProvider>
    </RoleGuard>
  );
}
