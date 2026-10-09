import { AuditTrail } from '@/components/audit/AuditTrail';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';

export default function BrgyActivity() {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user?.barangay?.name}
        title="Activity log"
        description="Sign-ins and changes made in this barangay."
      />
      <AuditTrail scoped />
    </div>
  );
}
