import { PageHeader } from '@/components/PageHeader';
import { UsersPanel } from '@/components/UsersPanel';
import { useAuth } from '@/context/AuthContext';

export default function BrgyUsers() {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user?.barangay?.name}
        title="Staff accounts"
        description="Barangay admins can add staff and viewers for this barangay only."
      />
      <UsersPanel createLabel="New staff account" />
    </div>
  );
}
