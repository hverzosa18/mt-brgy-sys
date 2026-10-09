import { RESIDENT_STATUS_LABELS, RESIDENT_STATUSES, SEX_LABELS } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Eye, MoreHorizontal, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { residentsApi, statsApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { ExportButton } from '@/components/ExportButton';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { ResidentStatusBadge, SECTOR_SHORT, SectorBadges } from '@/components/residents/badges';
import { SearchInput } from '@/components/SearchInput';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { useEligibilityTypes } from '@/hooks/useEligibilityTypes';
import { useListParams } from '@/hooks/useListParams';
import { useSaveMutation } from '@/hooks/useSaveMutation';
import { useSearchBox } from '@/hooks/useSearchBox';
import { cn, formatNumber, initials } from '@/lib/utils';

const AGE_GROUPS = {
  all: { label: 'All ages' },
  minors: { label: 'Minors (0–17)', ageMax: 17 },
  youth: { label: 'Youth (15–30)', ageMin: 15, ageMax: 30 },
  adults: { label: 'Adults (18–59)', ageMin: 18, ageMax: 59 },
  seniors: { label: 'Seniors (60+)', ageMin: 60 },
};

const formatBirthDate = (iso) =>
  iso ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '—';

export default function BrgyResidents() {
  const navigate = useNavigate();
  const { canWrite } = useAuth();
  const [params, setParams] = useListParams();
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [deleting, setDeleting] = useState(null);
  const { types: sectorTypes } = useEligibilityTypes();

  const ageGroup = AGE_GROUPS[params.age] ?? AGE_GROUPS.all;
  const query = {
    page: params.page,
    search: params.search,
    sector: params.sector,
    status: params.status === 'any' ? 'all' : (params.status ?? 'active'),
    sex: params.sex,
    ageMin: ageGroup.ageMin,
    ageMax: ageGroup.ageMax,
    sort: params.sort,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['residents', 'list', query],
    queryFn: () => residentsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const { data: stats } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });

  const remove = useSaveMutation({
    mutationFn: (r) => residentsApi.remove(r.id),
    invalidate: [['residents'], ['stats']],
    success: (_d, r) => `${r.fullName} removed`,
    onSuccess: () => setDeleting(null),
  });

  const rows = data?.data ?? [];
  const activeSector = params.sector;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Records"
        title="Residents"
        description={
          stats?.residents != null
            ? `${formatNumber(stats.residents)} active residents registered in this barangay.`
            : 'Resident profiles for this barangay.'
        }
        actions={
          canWrite && (
            <>
              <ExportButton dataset="residents" params={query} />
              <Button asChild>
                <Link to="/brgy/residents/new">
                  <Plus /> New resident
                </Link>
              </Button>
            </>
          )
        }
      />

      {/* Sector quick filters — spec §8 "sector filter" */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setParams({ sector: undefined })}
          className={cn(
            'rounded-full border px-3 py-1 text-sm transition-colors',
            !activeSector ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
          )}
        >
          All residents
        </button>
        {sectorTypes.map(({ code: s, label }) => (
          <button
            key={s}
            type="button"
            aria-pressed={activeSector === s}
            onClick={() => setParams({ sector: activeSector === s ? undefined : s })}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
              activeSector === s ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'
            )}
          >
            {SECTOR_SHORT[s] ?? label}
            {stats?.sectors && (
              <span className={cn('tabular text-xs', activeSector === s ? 'opacity-80' : 'text-muted-foreground')}>
                {formatNumber(stats.sectors[s] ?? 0)}
              </span>
            )}
          </button>
        ))}
      </div>

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput placeholder="Search name… e.g. juan cruz" className="lg:w-72" {...search} />
          <Select value={params.status ?? 'active'} onValueChange={(v) => setParams({ status: v })}>
            <SelectTrigger className="w-full lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESIDENT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {RESIDENT_STATUS_LABELS[s]}
                </SelectItem>
              ))}
              <SelectItem value="any">All statuses</SelectItem>
            </SelectContent>
          </Select>
          <Select value={params.sex ?? 'any'} onValueChange={(v) => setParams({ sex: v === 'any' ? undefined : v })}>
            <SelectTrigger className="w-full lg:w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any sex</SelectItem>
              <SelectItem value="male">Male</SelectItem>
              <SelectItem value="female">Female</SelectItem>
            </SelectContent>
          </Select>
          <Select value={params.age ?? 'all'} onValueChange={(v) => setParams({ age: v })}>
            <SelectTrigger className="w-full lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(AGE_GROUPS).map(([k, g]) => (
                <SelectItem key={k} value={k}>
                  {g.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={params.sort ?? 'name'} onValueChange={(v) => setParams({ sort: v })}>
            <SelectTrigger className="w-full lg:ml-auto lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Sort: Last name</SelectItem>
              <SelectItem value="newest">Sort: Recently added</SelectItem>
              <SelectItem value="age">Sort: Oldest first</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Resident</TableHead>
              <TableHead>Age / Sex</TableHead>
              <TableHead>Birth date</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Sectors</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12 pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton cols={7} />
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7}>
                  <EmptyState
                    icon={Users}
                    title={params.search || params.sector ? 'No matching residents' : 'No residents yet'}
                    description={
                      params.search || params.sector
                        ? 'Try a different name or clear the filters.'
                        : 'Register the first resident to start building the barangay’s records.'
                    }
                    action={
                      canWrite &&
                      !params.search && (
                        <Button size="sm" asChild>
                          <Link to="/brgy/residents/new">
                            <Plus /> New resident
                          </Link>
                        </Button>
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate(`/brgy/residents/${r.id}`)}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className="bg-secondary text-secondary-foreground">
                          {initials(`${r.firstName} ${r.lastName}`)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 leading-tight">
                        <p className="truncate font-medium">
                          {r.lastName}, {r.firstName} {r.middleName ? `${r.middleName[0]}.` : ''} {r.suffix ?? ''}
                        </p>
                        {r.contact && <p className="text-muted-foreground truncate text-xs">{r.contact}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="tabular">
                    {r.age} <span className="text-muted-foreground">· {SEX_LABELS[r.sex]?.[0] ?? '—'}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatBirthDate(r.birthDate)}</TableCell>
                  <TableCell className="text-muted-foreground max-w-56 truncate">{r.address || '—'}</TableCell>
                  <TableCell>
                    <SectorBadges sectors={r.sectors} />
                  </TableCell>
                  <TableCell>
                    <ResidentStatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="pr-4" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8">
                          <MoreHorizontal />
                          <span className="sr-only">Actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => navigate(`/brgy/residents/${r.id}`)}>
                          {canWrite ? <Pencil /> : <Eye />} {canWrite ? 'Open / edit' : 'View profile'}
                        </DropdownMenuItem>
                        {canWrite && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(r)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination meta={data?.meta} onPageChange={(page) => setParams({ page })} />
      </Card>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.fullName}?`}
        description="The profile is removed from lists and searches. It stays in the database (soft delete) so the activity log remains complete. To record a death or move-out, change the status instead."
        confirmLabel="Delete resident"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </div>
  );
}
