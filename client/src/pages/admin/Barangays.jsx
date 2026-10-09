import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2, Eye, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { barangaysApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CityCombobox, ProvinceCombobox } from '@/components/EntityCombobox';
import { EmptyState } from '@/components/EmptyState';
import { BarangayFormDialog } from '@/components/forms/BarangayFormDialog';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { SearchInput } from '@/components/SearchInput';
import { StatusBadge } from '@/components/StatusBadge';
import { TableSkeleton } from '@/components/TableSkeleton';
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
import { useListParams } from '@/hooks/useListParams';
import { useSaveMutation } from '@/hooks/useSaveMutation';
import { useSearchBox } from '@/hooks/useSearchBox';
import { formatNumber } from '@/lib/utils';

export default function AdminBarangays() {
  const navigate = useNavigate();
  const [params, setParams] = useListParams();
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [labels, setLabels] = useState({});
  const [editing, setEditing] = useState(null); // null | 'new' | barangay
  const [deleting, setDeleting] = useState(null);

  const query = {
    page: params.page,
    search: params.search,
    provinceId: params.provinceId,
    cityId: params.cityId,
    status: params.status,
    hasUsers: params.onboarded,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['barangays', query],
    queryFn: () => barangaysApi.list(query),
    placeholderData: keepPreviousData,
  });

  const remove = useSaveMutation({
    mutationFn: (b) => barangaysApi.remove(b.id),
    invalidate: [['barangays'], ['stats']],
    success: (_d, b) => `${b.name} deleted`,
    onSuccess: () => setDeleting(null),
  });

  const rows = data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Barangays"
        description="All barangays imported from PSGC. Open one to see its details and assigned users."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> New barangay
          </Button>
        }
      />

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchInput placeholder="Search name or PSGC code…" {...search} />
          <ProvinceCombobox
            className="lg:w-56"
            clearable
            value={params.provinceId ?? null}
            initialLabel={labels.province}
            onChange={(id, item) => {
              setLabels((l) => ({ ...l, province: item?.name, city: undefined }));
              setParams({ provinceId: id, cityId: undefined });
            }}
            placeholder="All provinces"
          />
          <CityCombobox
            className="lg:w-60"
            clearable
            provinceId={params.provinceId}
            value={params.cityId ?? null}
            initialLabel={labels.city}
            onChange={(id, item) => {
              setLabels((l) => ({ ...l, city: item?.name }));
              setParams({ cityId: id });
            }}
            placeholder="All cities / municipalities"
          />
          <Select value={params.status ?? 'all'} onValueChange={(v) => setParams({ status: v })}>
            <SelectTrigger className="w-full lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
          <Select value={params.onboarded ?? 'all'} onValueChange={(v) => setParams({ onboarded: v })}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All barangays</SelectItem>
              <SelectItem value="true">With user accounts</SelectItem>
              <SelectItem value="false">No accounts yet</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Barangay</TableHead>
              <TableHead>PSGC</TableHead>
              <TableHead>City / Municipality</TableHead>
              <TableHead>Province</TableHead>
              <TableHead className="text-right">Users</TableHead>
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
                  <EmptyState icon={Building2} title="No barangays found" description="Try a different search or filter." />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((b) => (
                <TableRow key={b.id} className="cursor-pointer" onClick={() => navigate(`/admin/barangays/${b.id}`)}>
                  <TableCell className="pl-4 font-medium">{b.name}</TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">{b.code}</TableCell>
                  <TableCell>{b.city.name}</TableCell>
                  <TableCell className="text-muted-foreground">{b.city.province.name}</TableCell>
                  <TableCell className="tabular text-right">{formatNumber(b._count.users)}</TableCell>
                  <TableCell>
                    <StatusBadge status={b.status} />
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
                        <DropdownMenuItem onSelect={() => navigate(`/admin/barangays/${b.id}`)}>
                          <Eye /> View details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setEditing(b)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(b)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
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

      <BarangayFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        barangay={editing === 'new' ? null : editing}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Only barangays without user accounts can be deleted. To retire a barangay that has records, set it to Inactive instead."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </div>
  );
}
