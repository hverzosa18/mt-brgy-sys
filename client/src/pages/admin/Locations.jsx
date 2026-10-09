import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MapPinned, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { citiesApi, provincesApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ProvinceCombobox } from '@/components/EntityCombobox';
import { EmptyState } from '@/components/EmptyState';
import { CityFormDialog } from '@/components/forms/CityFormDialog';
import { ProvinceFormDialog } from '@/components/forms/ProvinceFormDialog';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { SearchInput } from '@/components/SearchInput';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Badge } from '@/components/ui/badge';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { useListParams } from '@/hooks/useListParams';
import { useSaveMutation } from '@/hooks/useSaveMutation';
import { formatNumber } from '@/lib/utils';

function RowActions({ onEdit, onDelete }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8">
          <MoreHorizontal />
          <span className="sr-only">Actions</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProvincesTab() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const search = useDebounce(text, 300);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const query = { page, search: search || undefined };
  const { data, isLoading } = useQuery({
    queryKey: ['provinces', query],
    queryFn: () => provincesApi.list(query),
    placeholderData: keepPreviousData,
  });
  const remove = useSaveMutation({
    mutationFn: (p) => provincesApi.remove(p.id),
    invalidate: [['provinces'], ['stats']],
    success: (_d, p) => `${p.name} deleted`,
    onSuccess: () => setDeleting(null),
  });
  const rows = data?.data ?? [];

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
        <SearchInput
          placeholder="Search province or code…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPage(1);
          }}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing('new')}>
          <Plus /> New province
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Province</TableHead>
            <TableHead>PSGC</TableHead>
            <TableHead>Region</TableHead>
            <TableHead className="text-right">Cities / Mun.</TableHead>
            <TableHead className="w-12 pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5}>
                <EmptyState icon={MapPinned} title="No provinces found" />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="pl-4 font-medium">{p.name}</TableCell>
                <TableCell className="text-muted-foreground font-mono text-xs">{p.code}</TableCell>
                <TableCell className="text-muted-foreground">{p.region}</TableCell>
                <TableCell className="tabular text-right">{formatNumber(p._count.cities)}</TableCell>
                <TableCell className="pr-4">
                  <RowActions onEdit={() => setEditing(p)} onDelete={() => setDeleting(p)} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <Pagination meta={data?.meta} onPageChange={setPage} />

      <ProvinceFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        province={editing === 'new' ? null : editing}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Only provinces without cities or municipalities can be deleted."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </Card>
  );
}

function CitiesTab() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const search = useDebounce(text, 300);
  const [provinceId, setProvinceId] = useState(null);
  const [type, setType] = useState('all');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const query = { page, search: search || undefined, provinceId: provinceId ?? undefined, type };
  const { data, isLoading } = useQuery({
    queryKey: ['cities', query],
    queryFn: () => citiesApi.list(query),
    placeholderData: keepPreviousData,
  });
  const remove = useSaveMutation({
    mutationFn: (c) => citiesApi.remove(c.id),
    invalidate: [['cities'], ['provinces'], ['stats']],
    success: (_d, c) => `${c.name} deleted`,
    onSuccess: () => setDeleting(null),
  });
  const rows = data?.data ?? [];

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
        <SearchInput
          placeholder="Search city, municipality or code…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPage(1);
          }}
        />
        <ProvinceCombobox
          className="lg:w-56"
          clearable
          value={provinceId}
          onChange={(id) => {
            setProvinceId(id);
            setPage(1);
          }}
          placeholder="All provinces"
        />
        <Select
          value={type}
          onValueChange={(v) => {
            setType(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full lg:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Cities & municipalities</SelectItem>
            <SelectItem value="city">Cities only</SelectItem>
            <SelectItem value="municipality">Municipalities only</SelectItem>
          </SelectContent>
        </Select>
        <Button className="lg:ml-auto" onClick={() => setEditing('new')}>
          <Plus /> New city / municipality
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>PSGC</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Province</TableHead>
            <TableHead className="text-right">Barangays</TableHead>
            <TableHead className="w-12 pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableSkeleton cols={6} />
          ) : rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6}>
                <EmptyState icon={MapPinned} title="No cities or municipalities found" />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="pl-4 font-medium">{c.name}</TableCell>
                <TableCell className="text-muted-foreground font-mono text-xs">{c.code}</TableCell>
                <TableCell>
                  <Badge variant={c.type === 'city' ? 'secondary' : 'outline'}>
                    {c.type === 'city' ? 'City' : 'Municipality'}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.province.name}</TableCell>
                <TableCell className="tabular text-right">{formatNumber(c._count.barangays)}</TableCell>
                <TableCell className="pr-4">
                  <RowActions onEdit={() => setEditing(c)} onDelete={() => setDeleting(c)} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <Pagination meta={data?.meta} onPageChange={setPage} />

      <CityFormDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} city={editing === 'new' ? null : editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Only cities or municipalities without barangays can be deleted."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </Card>
  );
}

export default function AdminLocations() {
  const [params, setParams] = useListParams({ tab: 'provinces' });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Provinces & Cities"
        description="The geographic hierarchy (Province → City / Municipality → Barangay), seeded from the Philippine Standard Geographic Code."
      />
      <Tabs value={params.tab} onValueChange={(tab) => setParams({ tab })}>
        <TabsList>
          <TabsTrigger value="provinces">Provinces</TabsTrigger>
          <TabsTrigger value="cities">Cities & Municipalities</TabsTrigger>
        </TabsList>
        <TabsContent value="provinces" className="mt-2">
          <ProvincesTab />
        </TabsContent>
        <TabsContent value="cities" className="mt-2">
          <CitiesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
