import { RENEWAL_WINDOW_DAYS, ROLE_LABELS } from '@brgy/shared';
import { useQuery } from '@tanstack/react-query';
import { Accessibility, ArrowRight, BellRing, HeartHandshake, Home, MapPin, Pencil, Phone, UserCog, Users } from 'lucide-react';
import { Link } from 'react-router';
import { ExpiryCell, SectorBadge } from '@/components/residents/badges';
import { useState } from 'react';
import { statsApi } from '@/api/endpoints';
import { AgeSexPyramid, RankedBars, RegistrationsLine } from '@/components/charts/charts';
import { BarangayFormDialog } from '@/components/forms/BarangayFormDialog';
import { PageHeader } from '@/components/PageHeader';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/utils';


export default function BrgyDashboard() {
  const { user, isBrgyAdmin } = useAuth();
  const [editing, setEditing] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });
  const { data: charts, isLoading: chartsLoading } = useQuery({ queryKey: ['stats', 'charts'], queryFn: statsApi.charts });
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
        <StatCard label="Seniors" value={data && (data.sectors?.senior ?? 0)} icon={HeartHandshake} loading={isLoading} hint="Age 60+, tagged automatically" />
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
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Punong Barangay</span>
                  <span className="font-medium">{b.punongBarangay || <span className="text-gold-foreground font-normal">Not set</span>}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="text-muted-foreground size-4 shrink-0" />
                  <span>{b.contact || <span className="text-muted-foreground">No contact number yet</span>}</span>
                </div>
                {isBrgyAdmin && (
                  <Button variant="outline" size="sm" className="w-full" onClick={() => setEditing(true)}>
                    <Pencil /> Edit profile & officials
                  </Button>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="text-gold-foreground size-4" /> Renewal reminders
            </CardTitle>
            <CardDescription>Sector IDs expiring within {RENEWAL_WINDOW_DAYS} days, soonest first.</CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/brgy/eligibility?status=expiring&sort=expiry">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : !data?.upcomingRenewals?.length ? (
              <p className="text-muted-foreground text-sm">Nothing due in the next {RENEWAL_WINDOW_DAYS} days.</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {data.upcomingRenewals.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <Link to={`/brgy/residents/${r.residentId}`} className="min-w-40 flex-1 font-medium hover:underline">
                      {r.residentName}
                    </Link>
                    <SectorBadge sector={r.type} />
                    <span className="text-muted-foreground font-mono text-xs">{r.idNumber ?? 'No ID no.'}</span>
                    <ExpiryCell date={r.expiryDate} days={r.daysToExpiry} status={r.effectiveStatus} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts (Phase 6) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <AgeSexPyramid data={charts?.ageSex} loading={chartsLoading} />
        <div className="grid gap-6">
          <RankedBars
            title="Residents by sector"
            description="Active residents with an active or expired sector record."
            data={charts?.sectors}
            categoryKey="label"
            categoryLabel="Sector"
            loading={chartsLoading}
          />
          <RegistrationsLine data={charts?.registrations} loading={chartsLoading} />
        </div>
        <RankedBars
          title="Residents by purok"
          description="Based on each resident's household."
          data={charts?.puroks}
          categoryKey="purok"
          categoryLabel="Purok"
          loading={chartsLoading}
          className="lg:col-span-2"
        />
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
