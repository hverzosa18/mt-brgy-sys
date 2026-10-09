import { ROLE_LABELS } from '@brgy/shared';
import { Badge } from '@/components/ui/badge';

export function StatusBadge({ status }) {
  return status === 'active' ? (
    <Badge variant="success">
      <span className="size-1.5 rounded-full bg-current" /> Active
    </Badge>
  ) : (
    <Badge variant="muted">
      <span className="size-1.5 rounded-full bg-current" /> Inactive
    </Badge>
  );
}

const roleVariant = {
  super_admin: 'default',
  brgy_admin: 'gold',
  brgy_staff: 'secondary',
  viewer: 'outline',
};

export function RoleBadge({ role }) {
  return <Badge variant={roleVariant[role] ?? 'outline'}>{ROLE_LABELS[role] ?? role}</Badge>;
}
