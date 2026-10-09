import { RENEWAL_WINDOW_DAYS } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BadgeCheck, BellRing, Bot, Paperclip, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { eligibilitiesApi } from '@/api/endpoints';
import { EligibilityFormDialog } from '@/components/eligibility/EligibilityFormDialog';
import { EmptyState } from '@/components/EmptyState';
import { ExportButton } from '@/components/ExportButton';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { EligibilityStatusBadge, ExpiryCell, SectorBadge } from '@/components/residents/badges';
import { SearchInput } from '@/components/SearchInput';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { useListParams } from '@/hooks/useListParams';
import { useSearchBox } from '@/hooks/useSearchBox';
import { cn, formatDate, formatNumber } from '@/lib/utils';

function SectorCard({ s, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'bg-card flex flex-col gap-3 rounded-xl border p-4 text-left shadow-sm transition-colors',
        selected ? 'border-primary ring-primary/20 ring-2' : 'hover:border-primary/40'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm leading-tight font-semibold">{s.label}</p>
        {s.automatic && (
          <span title="Tagged automatically">
            <Bot className="text-muted-foreground size-4" />
          </span>
        )}
      </div>
      <p className="tabular text-3xl font-bold tracking-tight">{formatNumber(s.total)}</p>
      <dl className="text-muted-foreground grid grid-cols-3 gap-1 text-[11px] leading-tight">
        <div>
          <dt>Expiring</dt>
          <dd className={cn('tabular text-sm font-semibold', s.expiring ? 'text-gold-foreground' : 'text-foreground')}>{s.expiring}</dd>
        </div>
        <div>
          <dt>Expired</dt>
          <dd className={cn('tabular text-sm font-semibold', s.expired ? 'text-destructive' : 'text-foreground')}>{s.expired}</dd>
        </div>
        <div>
          <dt>No ID no.</dt>
          <dd className="tabular text-foreground text-sm font-semibold">{s.missingId}</dd>
        </div>
      </dl>
    </button>
  );
}

export default function BrgyEligibility() {
  const { canWrite } = useAuth();
  const [params, setParams] = useListParams();
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [editing, setEditing] = useState(null); // null | 'new' | record

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['eligibilities', 'summary'],
    queryFn: () => eligibilitiesApi.summary(),
  });

  const query = {
    page: params.page,
    search: params.search,
    type: params.type,
    status: params.status,
    missingId: params.missingId,
    sort: params.sort ?? (params.status === 'expiring' ? 'expiry' : 'name'),
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['eligibilities', 'list', query],
    queryFn: () => eligibilitiesApi.list(query),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];

  const expiringTotal = (summary ?? []).reduce((n, s) => n + s.expiring, 0);
  const expiredTotal = (summary ?? []).reduce((n, s) => n + s.expired, 0);
  const filtered = Boolean(params.search || params.type || params.status || params.missingId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Records"
        title="Eligibility"
        description="Residents tagged by sector, with ID numbers, validity and supporting documents."
        actions={
          canWrite && (
            <>
              <ExportButton dataset="eligibilities" params={query} />
              <Button onClick={() => setEditing('new')}>
                <Plus /> New record
              </Button>
            </>
          )
        }
      />

      {/* Renewal reminders — spec §10.2 */}
      {(expiringTotal > 0 || expiredTotal > 0) && (
        <div className="border-gold/50 bg-gold/10 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
          <BellRing className="text-gold-foreground size-4" />
          <span className="flex-1">
            {expiringTotal > 0 && (
              <>
                <strong>{expiringTotal}</strong> ID{expiringTotal === 1 ? '' : 's'} expire within {RENEWAL_WINDOW_DAYS} days
              </>
            )}
            {expiringTotal > 0 && expiredTotal > 0 && ' · '}
            {expiredTotal > 0 && (
              <>
                <strong>{expiredTotal}</strong> already expired
              </>
            )}
            .
          </span>
          {expiringTotal > 0 && (
            <Button size="sm" variant="outline" onClick={() => setParams({ status: 'expiring', type: undefined, sort: 'expiry' })}>
              Show expiring
            </Button>
          )}
          {expiredTotal > 0 && (
            <Button size="sm" variant="outline" onClick={() => setParams({ status: 'expired', type: undefined })}>
              Show expired
            </Button>
          )}
        </div>
      )}

      {/* Sector cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {summaryLoading
          ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
          : (summary ?? []).map((s) => (
              <SectorCard
                key={s.code}
                s={s}
                selected={params.type === s.code}
                onSelect={() => setParams({ type: params.type === s.code ? undefined : s.code })}
              />
            ))}
      </div>

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput placeholder="Search resident or ID no.…" className="lg:w-72" {...search} />
          <Select value={params.type ?? 'all'} onValueChange={(v) => setParams({ type: v })}>
            <SelectTrigger className="w-full lg:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sectors</SelectItem>
              {(summary ?? []).map((s) => (
                <SelectItem key={s.code} value={s.code}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={params.status ?? 'all'} onValueChange={(v) => setParams({ status: v })}>
            <SelectTrigger className="w-full lg:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="expiring">Expiring in {RENEWAL_WINDOW_DAYS} days</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="revoked">Revoked</SelectItem>
            </SelectContent>
          </Select>
          <Select value={params.missingId ?? 'all'} onValueChange={(v) => setParams({ missingId: v === 'true' ? 'true' : undefined })}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">With or without ID</SelectItem>
              <SelectItem value="true">Missing ID number</SelectItem>
            </SelectContent>
          </Select>
          <Select value={query.sort} onValueChange={(v) => setParams({ sort: v })}>
            <SelectTrigger className="w-full lg:ml-auto lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Sort: Last name</SelectItem>
              <SelectItem value="expiry">Sort: Expiry date</SelectItem>
              <SelectItem value="newest">Sort: Recently added</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Resident</TableHead>
              <TableHead>Sector</TableHead>
              <TableHead>ID number</TableHead>
              <TableHead>Issued</TableHead>
              <TableHead>Expiry</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-24 pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton cols={7} />
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7}>
                  <EmptyState
                    icon={BadgeCheck}
                    title={filtered ? 'No matching records' : 'No eligibility records yet'}
                    description={
                      filtered
                        ? 'Try a different sector, status or search.'
                        : 'Seniors are tagged automatically. Add PWD, Solo Parent and other records from here or from a resident’s profile.'
                    }
                  />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="pl-4">
                    <Link to={`/brgy/residents/${r.residentId}`} className="font-medium hover:underline">
                      {r.resident?.lastName}, {r.resident?.firstName}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {r.resident?.age} yrs
                      {r.resident?.household && ` · Household ${r.resident.household.householdNo}`}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <SectorBadge sector={r.type} />
                      {r.details?.autoTagged && (
                        <span title="Added automatically">
                          <Bot className="text-muted-foreground size-3.5" />
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.idNumber ?? <span className="text-muted-foreground font-sans">—</span>}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(r.issuedDate)}</TableCell>
                  <TableCell>
                    <ExpiryCell date={r.expiryDate} days={r.daysToExpiry} status={r.effectiveStatus} />
                  </TableCell>
                  <TableCell>
                    <EligibilityStatusBadge status={r.effectiveStatus} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {r.documentCount > 0 && (
                        <span className="text-muted-foreground flex items-center gap-1 text-xs" title="Documents">
                          <Paperclip className="size-3" /> {r.documentCount}
                        </span>
                      )}
                      {canWrite && (
                        <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)}>
                          <Pencil />
                          <span className="sr-only">Edit</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination meta={data?.meta} onPageChange={(page) => setParams({ page })} />
      </Card>

      <EligibilityFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        record={editing === 'new' ? null : editing}
        defaultType={params.type}
      />
    </div>
  );
}
