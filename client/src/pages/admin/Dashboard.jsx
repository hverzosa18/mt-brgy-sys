import { ROLE_LABELS } from '@brgy/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, Map as MapIcon, MapPinned, UserCog } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { statsApi } from '@/api/endpoints';
import { AgeSexPyramid, RankedBars, RegistrationsLine } from '@/components/charts/charts';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatNumber } from '@/lib/utils';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });
  const { data: charts, isLoading: chartsLoading } = useQuery({ queryKey: ['stats', 'charts'], queryFn: statsApi.charts });

  const roles = ['brgy_admin', 'brgy_staff', 'viewer', 'super_admin'];
  const maxRole = Math.max(1, ...roles.map((r) => data?.users.byRole[r] ?? 0));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Super admin"
        title="Platform overview"
        description="Geographic coverage and account activity across all barangays."
        actions={
          <Button asChild>
            <Link to="/admin/users">
              <UserCog /> Manage users
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Provinces" value={data?.provinces} icon={MapIcon} loading={isLoading} />
        <StatCard label="Cities / Mun." value={data?.cities} icon={MapPinned} loading={isLoading} />
        <StatCard label="Barangays" value={data?.barangays} icon={Building2} loading={isLoading} hint="From PSGC" />
        <StatCard
          label="Onboarded"
          value={data?.onboardedBarangays}
          icon={CheckCircle2}
          loading={isLoading}
          accent
          hint="Active, with user accounts"
        />
        <StatCard label="User accounts" value={data?.users.total} icon={UserCog} loading={isLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Onboarded barangays</CardTitle>
            <CardDescription>
              Barangays with the most user accounts · {formatNumber(data?.residents)} active residents and{' '}
              {formatNumber(data?.households)} households platform-wide.
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/admin/barangays?onboarded=true">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {!isLoading && !data?.topBarangays.length ? (
              <EmptyState
                icon={Building2}
                title="No barangays onboarded yet"
                description="Create a Barangay Admin account to onboard a barangay (Seed flow step 3)."
                action={
                  <Button size="sm" asChild>
                    <Link to="/admin/users">Create barangay admin</Link>
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Barangay</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Residents</TableHead>
                    <TableHead className="text-right">Households</TableHead>
                    <TableHead className="pr-6 text-right">Users</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.topBarangays.map((b) => (
                    <TableRow key={b.id} className="cursor-pointer" onClick={() => navigate(`/admin/barangays/${b.id}`)}>
                      <TableCell className="pl-6 font-medium">{b.name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {b.city}, {b.province}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={b.status} />
                      </TableCell>
                      <TableCell className="tabular text-right">{formatNumber(b.residents)}</TableCell>
                      <TableCell className="tabular text-right">{formatNumber(b.households)}</TableCell>
                      <TableCell className="tabular pr-6 text-right">{formatNumber(b.users)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Accounts by role</CardTitle>
            <CardDescription>Active and inactive, excluding deleted.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {roles.map((r) => {
              const n = data?.users.byRole[r] ?? 0;
              return (
                <div key={r} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span>{ROLE_LABELS[r]}</span>
                    <span className="tabular font-semibold">{formatNumber(n)}</span>
                  </div>
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${(n / maxRole) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <RankedBars
          title="Residents by barangay"
          description="Top 10 barangays by active residents."
          data={charts?.topBarangays}
          categoryKey="barangay"
          categoryLabel="Barangay"
          loading={chartsLoading}
        />
        <RegistrationsLine data={charts?.registrations} loading={chartsLoading} description="Residents added per month across all barangays." />
        <AgeSexPyramid data={charts?.ageSex} loading={chartsLoading} />
        <RankedBars
          title="Residents by sector"
          description="Platform-wide, active residents."
          data={charts?.sectors}
          categoryKey="label"
          categoryLabel="Sector"
          loading={chartsLoading}
        />
      </div>
    </div>
  );
}
