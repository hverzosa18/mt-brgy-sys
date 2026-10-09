import { ROLE_LABELS, ROLE_VALUES, BARANGAY_ROLES } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { KeyRound, MoreHorizontal, Pencil, Plus, Trash2, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { usersApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { BarangayCombobox } from '@/components/EntityCombobox';
import { EmptyState } from '@/components/EmptyState';
import { UserFormDialog } from '@/components/forms/UserFormDialog';
import { Pagination } from '@/components/Pagination';
import { SearchInput } from '@/components/SearchInput';
import { RoleBadge, StatusBadge } from '@/components/StatusBadge';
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
import { useDebounce } from '@/hooks/useDebounce';
import { useSaveMutation } from '@/hooks/useSaveMutation';
import { formatDateTime, initials } from '@/lib/utils';

/**
 * User list with filters and create/edit/delete.
 * @param barangay  when set, the list is fixed to this barangay (barangay detail page).
 */
export function UsersPanel({ barangay, createLabel = 'New user', showCreate = true }) {
  const { isSuperAdmin, user: me } = useAuth();
  const [filters, setFilters] = useState({ page: 1, role: 'all', status: 'all', barangayId: null });
  const [searchText, setSearchText] = useState('');
  const search = useDebounce(searchText, 300);
  const [editing, setEditing] = useState(null); // null | 'new' | user
  const [deleting, setDeleting] = useState(null);

  const setFilter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const showBarangayColumn = isSuperAdmin && !barangay;

  const query = {
    page: filters.page,
    search: search || undefined,
    role: filters.role,
    status: filters.status,
    barangayId: barangay?.id ?? filters.barangayId ?? undefined,
  };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['users', query],
    queryFn: () => usersApi.list(query),
    placeholderData: keepPreviousData,
  });

  const remove = useSaveMutation({
    mutationFn: (u) => usersApi.remove(u.id),
    invalidate: [['users'], ['barangays'], ['stats']],
    success: (_d, u) => `${u.name} removed`,
    onSuccess: () => setDeleting(null),
  });
  const unlock = useSaveMutation({
    mutationFn: (u) => usersApi.unlock(u.id),
    invalidate: [['users']],
    success: (_d, u) => `${u.name} unlocked`,
  });

  const rows = data?.data ?? [];
  const roleOptions = isSuperAdmin && !barangay ? ROLE_VALUES : BARANGAY_ROLES;
  const colCount = showBarangayColumn ? 6 : 5;

  return (
    <>
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <SearchInput placeholder="Search name or email…" value={searchText} onChange={(e) => {
            setSearchText(e.target.value);
            setFilters((f) => ({ ...f, page: 1 }));
          }} />
          <Select value={filters.role} onValueChange={(v) => setFilter({ role: v })}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {roleOptions.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.status} onValueChange={(v) => setFilter({ status: v })}>
            <SelectTrigger className="w-full lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
          {showBarangayColumn && (
            <BarangayCombobox
              className="lg:w-64"
              clearable
              value={filters.barangayId}
              onChange={(id) => setFilter({ barangayId: id })}
              placeholder="All barangays"
            />
          )}
          {showCreate && (
            <Button className="lg:ml-auto" onClick={() => setEditing('new')}>
              <Plus /> {createLabel}
            </Button>
          )}
        </div>

        <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">User</TableHead>
              <TableHead>Role</TableHead>
              {showBarangayColumn && <TableHead>Barangay</TableHead>}
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="w-12 pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton cols={colCount} />
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colCount}>
                  <EmptyState
                    icon={UserCog}
                    title="No users found"
                    description={barangay ? 'This barangay has no accounts yet.' : 'Try a different search or filter.'}
                  />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className="bg-secondary text-secondary-foreground">{initials(u.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 leading-tight">
                        <p className="truncate font-medium">
                          {u.name}
                          {u.id === me?.id && <span className="text-muted-foreground ml-1.5 text-xs font-normal">(you)</span>}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">{u.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RoleBadge role={u.role} />
                  </TableCell>
                  {showBarangayColumn && (
                    <TableCell>
                      {u.barangay ? (
                        <Link to={`/admin/barangays/${u.barangay.id}`} className="hover:underline">
                          {u.barangay.name}
                          <span className="text-muted-foreground block text-xs">{u.barangay.city?.name}</span>
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">All barangays</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <StatusBadge status={u.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{formatDateTime(u.lastLoginAt)}</TableCell>
                  <TableCell className="pr-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8">
                          <MoreHorizontal />
                          <span className="sr-only">Actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(u)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => unlock.mutate(u)}>
                          <KeyRound /> Clear login lock
                        </DropdownMenuItem>
                        {u.id !== me?.id && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(u)}>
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
        <Pagination meta={data?.meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>

      <UserFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        user={editing === 'new' ? null : editing}
        defaultBarangay={barangay}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="The account is deactivated and hidden immediately. Its history is kept for the audit trail."
        confirmLabel="Delete user"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </>
  );
}
