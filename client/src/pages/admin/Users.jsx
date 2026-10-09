import { PageHeader } from '@/components/PageHeader';
import { UsersPanel } from '@/components/UsersPanel';

export default function AdminUsers() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Users"
        description="Create accounts and assign roles. Every non-super-admin account belongs to exactly one barangay."
      />
      <UsersPanel />
    </div>
  );
}
