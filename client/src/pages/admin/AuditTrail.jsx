import { AuditTrail } from '@/components/audit/AuditTrail';
import { PageHeader } from '@/components/PageHeader';

export default function AdminAuditTrail() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Audit Trail"
        description="Every sign-in attempt and every change to barangays, geography, and user accounts — with before and after values."
      />
      <AuditTrail />
    </div>
  );
}
