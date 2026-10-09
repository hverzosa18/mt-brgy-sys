import { DWELLING_LABELS } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Home, Plus, UserRound, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { householdsApi, statsApi } from '@/api/endpoints';
import { EmptyState } from '@/components/EmptyState';
import { HouseholdFormDialog } from '@/components/households/HouseholdFormDialog';
import { ExportButton } from '@/components/ExportButton';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { SearchInput } from '@/components/SearchInput';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { useListParams } from '@/hooks/useListParams';
import { useSearchBox } from '@/hooks/useSearchBox';
import { formatNumber } from '@/lib/utils';

export const householdAddress = (h) => [h.street, h.purok].filter(Boolean).join(', ') || null;

export default function BrgyHouseholds() {
  const navigate = useNavigate();
  const { canWrite } = useAuth();
  const [params, setParams] = useListParams();
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [creating, setCreating] = useState(false);

  const query = {
    page: params.page,
    search: params.search,
    purok: params.purok,
    hasHead: params.head === 'with' ? 'true' : params.head === 'without' ? 'false' : undefined,
    sort: params.sort ?? 'number',
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['households', 'list', query],
    queryFn: () => householdsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const { data: puroks = [] } = useQuery({ queryKey: ['households', 'puroks'], queryFn: householdsApi.puroks });
  const { data: stats } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });

  const rows = data?.data ?? [];
  const filtered = Boolean(params.search || params.purok || params.head);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Records"
        title="Households"
        description={
          stats
            ? `${formatNumber(stats.households)} households · ${formatNumber(stats.residentsWithoutHousehold ?? 0)} active residents not yet assigned to one.`
            : 'Dwellings in this barangay and the residents who live in them.'
        }
        actions={
          canWrite && (
            <>
              <ExportButton dataset="households" params={query} />
              <Button onClick={() => setCreating(true)}>
                <Plus /> New household
              </Button>
            </>
          )
        }
      />

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <SearchInput placeholder="Search no., purok, street or head…" className="lg:w-72" {...search} />
          <Select value={params.purok ?? 'all'} onValueChange={(v) => setParams({ purok: v })}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All puroks</SelectItem>
              {puroks.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={params.head ?? 'all'} onValueChange={(v) => setParams({ head: v })}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">With or without head</SelectItem>
              <SelectItem value="with">Head assigned</SelectItem>
              <SelectItem value="without">No head yet</SelectItem>
            </SelectContent>
          </Select>
          <Select value={params.sort ?? 'number'} onValueChange={(v) => setParams({ sort: v })}>
            <SelectTrigger className="w-full lg:ml-auto lg:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="number">Sort: Household no.</SelectItem>
              <SelectItem value="members">Sort: Most members</SelectItem>
              <SelectItem value="newest">Sort: Recently added</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Household no.</TableHead>
              <TableHead>Head</TableHead>
              <TableHead>Address</TableHead>
              <TableHead className="text-right">Members</TableHead>
              <TableHead className="pr-4">Dwelling</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton cols={5} />
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5}>
                  <EmptyState
                    icon={Home}
                    title={filtered ? 'No matching households' : 'No households yet'}
                    description={filtered ? 'Try a different search or filter.' : 'Create a household, then link its members from the resident list.'}
                    action={
                      canWrite &&
                      !filtered && (
                        <Button size="sm" onClick={() => setCreating(true)}>
                          <Plus /> New household
                        </Button>
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((h) => (
                <TableRow key={h.id} className="cursor-pointer" onClick={() => navigate(`/brgy/households/${h.id}`)}>
                  <TableCell className="pl-4 font-mono font-medium">{h.householdNo}</TableCell>
                  <TableCell>
                    {h.head ? (
                      <span className="flex items-center gap-2">
                        <UserRound className="text-muted-foreground size-4" />
                        {h.head.fullName}
                      </span>
                    ) : (
                      <Badge variant="muted">No head yet</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-64 truncate">{householdAddress(h) ?? '—'}</TableCell>
                  <TableCell className="tabular text-right">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="text-muted-foreground size-3.5" />
                      {h.memberCount}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground pr-4">{DWELLING_LABELS[h.dwellingType] ?? '—'}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination meta={data?.meta} onPageChange={(page) => setParams({ page })} />
      </Card>

      <HouseholdFormDialog open={creating} onOpenChange={setCreating} onSaved={(h) => navigate(`/brgy/households/${h.id}`)} />
    </div>
  );
}
