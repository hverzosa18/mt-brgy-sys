import { ROLE_LABELS } from '@brgy/shared';
import { useQuery } from '@tanstack/react-query';
import { Accessibility, BadgeCheck, FileText, HeartHandshake, Home, MapPin, Pencil, Phone, UserCog, Users } from 'lucide-react';
import { useState } from 'react';
import { statsApi } from '@/api/endpoints';
import { BarangayFormDialog } from '@/components/forms/BarangayFormDialog';
import { PageHeader } from '@/components/PageHeader';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/utils';

const upcoming = [
  { icon: BadgeCheck, title: 'Eligibility', phase: 'Phase 5', text: 'Sector ID numbers, expiry dates, documents, nightly senior re-tagging.' },
  { icon: FileText, title: 'Reports', phase: 'Phase 6', text: 'Printable certificates and CSV exports.' },
];

export default function BrgyDashboard() {
  const { user, isBrgyAdmin } = useAuth();
  const [editing, setEditing] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });
  const b = data?.barangay;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={b ? `${b.city.name} · ${b.city.province.name}` : ' '}
        title={b ? `Barangay ${b.name}` : 'Dashboard'}
        description={`Signed in as ${ROLE_LABELS[user?.role]}.`}
      />

      {/* Spec §8: residents, households, seniors, PWD, solo parents */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Residents" value={data?.residents} icon={Users} loading={isLoading} hint="Active profiles" accent />
        <StatCard
          label="Households"
          value={data?.households}
          icon={Home}
          loading={isLoading}
          hint={data?.residentsWithoutHousehold ? `${formatNumber(data.residentsWithoutHousehold)} residents unassigned` : undefined}
        />
        <StatCard label="Seniors" value={data && (data.sectors?.senior ?? 0)} icon={HeartHandshake} loading={isLoading} hint="Age 60+, auto-tagged" />
        <StatCard label="PWD" value={data && (data.sectors?.pwd ?? 0)} icon={Accessibility} loading={isLoading} />
        <StatCard label="Solo parents" value={data && (data.sectors?.solo_parent ?? 0)} icon={UserCog} loading={isLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Barangay profile</CardTitle>
            <CardDescription>Shown on certificates and printed forms.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {isLoading || !b ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">PSGC code</span>
                  <span className="font-mono">{b.code}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <StatusBadge status={b.status} />
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                  <span>{b.address || <span className="text-muted-foreground">No office address yet</span>}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="text-muted-foreground size-4 shrink-0" />
                  <span>{b.contact || <span className="text-muted-foreground">No contact number yet</span>}</span>
                </div>
                {isBrgyAdmin && (
                  <Button variant="outline" size="sm" className="w-full" onClick={() => setEditing(true)}>
                    <Pencil /> Edit contact details
                  </Button>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Coming next</CardTitle>
            <CardDescription>Modules being rolled out for your barangay.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {upcoming.map((m) => (
              <div key={m.title} className="bg-muted/40 space-y-2 rounded-lg border p-4">
                <div className="flex items-center justify-between">
                  <m.icon className="text-primary size-5" />
                  <Badge variant="gold">{m.phase}</Badge>
                </div>
                <p className="font-semibold">{m.title}</p>
                <p className="text-muted-foreground text-xs leading-relaxed">{m.text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {data && (
        <p className="text-muted-foreground text-xs">
          Accounts: {Object.entries(data.users.byRole)
            .map(([r, n]) => `${formatNumber(n)} ${ROLE_LABELS[r]}`)
            .join(' · ') || 'none'}
        </p>
      )}

      {b && isBrgyAdmin && (
        <BarangayFormDialog open={editing} onOpenChange={setEditing} barangay={{ ...b, cityId: undefined }} limited />
      )}
    </div>
  );
}
