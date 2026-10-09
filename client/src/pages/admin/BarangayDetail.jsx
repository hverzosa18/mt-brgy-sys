import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Building2, MapPin, Pencil, Phone } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { barangaysApi } from '@/api/endpoints';
import { EmptyState } from '@/components/EmptyState';
import { BarangayFormDialog } from '@/components/forms/BarangayFormDialog';
import { PageHeader } from '@/components/PageHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { UsersPanel } from '@/components/UsersPanel';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/utils';

function Fact({ label, children }) {
  return (
    <div className="space-y-1">
      <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export default function AdminBarangayDetail() {
  const { id } = useParams();
  const [editing, setEditing] = useState(false);
  const { data: b, isLoading, isError } = useQuery({ queryKey: ['barangays', 'detail', id], queryFn: () => barangaysApi.get(id) });

  if (isError) {
    return (
      <EmptyState
        icon={Building2}
        title="Barangay not found"
        action={
          <Button asChild variant="outline">
            <Link to="/admin/barangays">Back to barangays</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link to="/admin/barangays">
          <ArrowLeft /> Barangays
        </Link>
      </Button>

      {isLoading ? (
        <Skeleton className="h-16 w-80" />
      ) : (
        <PageHeader
          eyebrow={`${b.city.name} · ${b.city.province.name}`}
          title={`Barangay ${b.name}`}
          description={b.city.province.region}
          actions={
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit barangay
            </Button>
          }
        />
      )}

      <Card className="py-5">
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              <Fact label="PSGC code">
                <span className="font-mono">{b.code}</span>
              </Fact>
              <Fact label="Status">
                <StatusBadge status={b.status} />
              </Fact>
              <Fact label="Office address">
                <span className="flex items-start gap-1.5">
                  <MapPin className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                  {b.address || <span className="text-muted-foreground">Not set</span>}
                </span>
              </Fact>
              <Fact label="Contact">
                <span className="flex items-center gap-1.5">
                  <Phone className="text-muted-foreground size-3.5" />
                  {b.contact || <span className="text-muted-foreground">Not set</span>}
                </span>
              </Fact>
              <Fact label="Last updated">{formatDateTime(b.updatedAt)}</Fact>
            </dl>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Assigned users</h2>
          <p className="text-muted-foreground text-sm">
            Start with a Barangay Admin — they can then add their own staff and viewers.
          </p>
        </div>
        {b && <UsersPanel barangay={{ id: b.id, name: b.name }} createLabel="Add user" />}
      </div>

      {b && <BarangayFormDialog open={editing} onOpenChange={setEditing} barangay={b} />}
    </div>
  );
}
