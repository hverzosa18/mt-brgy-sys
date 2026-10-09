import { ADMIN_PANEL_MODULES, AUDIT_ACTION_LABELS, AUDIT_MODULE_LABELS } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarRange, Eye, FilterX, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { auditApi, usersApi } from '@/api/endpoints';
import { ChangesDialog } from '@/components/audit/ChangesDialog';
import { BarangayCombobox, EntityCombobox } from '@/components/EntityCombobox';
import { EmptyState } from '@/components/EmptyState';
import { ExportButton } from '@/components/ExportButton';
import { Pagination } from '@/components/Pagination';
import { SearchInput } from '@/components/SearchInput';
import { RoleBadge } from '@/components/StatusBadge';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListParams } from '@/hooks/useListParams';
import { useSearchBox } from '@/hooks/useSearchBox';
import { cn, describeUserAgent, endOfDayISO, formatDateTime, startOfDayISO } from '@/lib/utils';

const TABS = [
  { value: 'login', label: 'Login' },
  { value: 'admin', label: 'Admin Panel Logs' },
  { value: 'users', label: 'User Management Logs' },
  { value: 'records', label: 'Barangay Records' },
  { value: 'all', label: 'All Activity' },
];

const REASONS = {
  unknown_email: 'Unknown email',
  wrong_password: 'Wrong password',
  wrong_password_locked: 'Wrong password — account locked',
  account_locked: 'Account locked',
  account_inactive: 'Account inactive',
  no_barangay: 'No barangay assigned',
  barangay_inactive: 'Barangay inactive',
  rate_limited: 'Too many attempts (rate limited)',
};

const ACTION_VARIANT = {
  create: 'success',
  update: 'secondary',
  delete: 'destructive',
  login: 'success',
  logout: 'muted',
  login_failed: 'destructive',
  export: 'gold',
};

const CRUD_ACTIONS = ['create', 'update', 'delete'];
/** Barangay data modules (households & eligibility join this tab in Phases 4–5). */
const RECORD_MODULES = ['resident', 'household', 'eligibility', 'certificate'];

function ActionBadge({ action }) {
  return <Badge variant={ACTION_VARIANT[action] ?? 'outline'}>{AUDIT_ACTION_LABELS[action] ?? action}</Badge>;
}

function When({ value }) {
  return <span className="tabular text-muted-foreground text-xs whitespace-nowrap">{formatDateTime(value)}</span>;
}

function Actor({ user, fallback }) {
  if (!user) return <span className="text-muted-foreground">{fallback ?? 'System'}</span>;
  return (
    <div className="min-w-0 leading-tight">
      <p className="truncate font-medium">
        {user.name}
        {user.deletedAt && <span className="text-muted-foreground ml-1 text-xs font-normal">(deleted)</span>}
      </p>
      <p className="text-muted-foreground truncate text-xs">{user.email}</p>
    </div>
  );
}

/** Best human label for the record an audit row is about. */
function recordLabel(row) {
  const v = row.newValues ?? row.oldValues ?? {};
  if (v['_meta.job'] || v._meta?.job) return 'Nightly eligibility job';
  if (v.controlNo) return `${v.controlNo} · ${v.residentName ?? ''}`;
  if (v._meta?.dataset) return `CSV export: ${v._meta.dataset} (${v._meta.rows} rows)`;
  if (v.residentName) return `${v.residentName} · ${v.typeLabel ?? v.type}`;
  if (v.code && v.label && row.module === 'eligibility') return `Sector: ${v.label}`;
  return v.fullName ?? v.name ?? v.email ?? (v.householdNo && `Household ${v.householdNo}`) ?? (row.recordId ? `${row.recordId.slice(0, 8)}…` : '—');
}

function BarangayCell({ barangay }) {
  if (!barangay) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="leading-tight">
      <p>{barangay.name}</p>
      <p className="text-muted-foreground text-xs">{barangay.city}</p>
    </div>
  );
}

function ViewButton({ onClick }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      <Eye /> View changes
    </Button>
  );
}

// ─── Tables per tab ─────────────────────────────────────────────────────

function LoginTable({ rows, showBarangay }) {
  return (
    <>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Time</TableHead>
          <TableHead>User</TableHead>
          <TableHead>Status</TableHead>
          {showBarangay && <TableHead>Barangay</TableHead>}
          <TableHead>IP address</TableHead>
          <TableHead className="pr-4">Device</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="pl-4">
              <When value={r.createdAt} />
            </TableCell>
            <TableCell>{r.user ? <Actor user={r.user} /> : <span className="font-mono text-xs">{r.email || '—'}</span>}</TableCell>
            <TableCell>
              <div className="flex flex-col items-start gap-1">
                <Badge variant={r.status === 'success' ? 'success' : 'destructive'}>
                  {r.status === 'success' ? 'Success' : 'Failed'}
                </Badge>
                {r.reason && <span className="text-muted-foreground text-xs">{REASONS[r.reason] ?? r.reason}</span>}
              </div>
            </TableCell>
            {showBarangay && (
              <TableCell>
                <BarangayCell barangay={r.barangay} />
              </TableCell>
            )}
            <TableCell className="font-mono text-xs">{r.ipAddress ?? '—'}</TableCell>
            <TableCell className="pr-4 text-xs" title={r.userAgent ?? undefined}>
              {describeUserAgent(r.userAgent)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </>
  );
}

function AuditTable({ rows, showBarangay, showModule, onView }) {
  return (
    <>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Time</TableHead>
          <TableHead>Performed by</TableHead>
          <TableHead>Action</TableHead>
          {showModule && <TableHead>Module</TableHead>}
          <TableHead>Record</TableHead>
          {showBarangay && <TableHead>Barangay</TableHead>}
          <TableHead className="pr-4 text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="pl-4">
              <When value={r.createdAt} />
            </TableCell>
            <TableCell>
              <Actor user={r.user} />
            </TableCell>
            <TableCell>
              <ActionBadge action={r.action} />
            </TableCell>
            {showModule && <TableCell>{AUDIT_MODULE_LABELS[r.module] ?? r.module}</TableCell>}
            <TableCell className="max-w-56 truncate font-medium">
              {recordLabel(r)}
              {r.newValues?.role && r.module === 'user' && (
                <span className="ml-2 align-middle">
                  <RoleBadge role={r.newValues.role} />
                </span>
              )}
            </TableCell>
            {showBarangay && (
              <TableCell>
                <BarangayCell barangay={r.barangay} />
              </TableCell>
            )}
            <TableCell className="pr-4 text-right">
              {(r.oldValues || r.newValues) && <ViewButton onClick={() => onView(r)} />}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </>
  );
}

function ActivityTable({ rows, showBarangay, onView }) {
  return (
    <>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Time</TableHead>
          <TableHead>User</TableHead>
          <TableHead>Event</TableHead>
          <TableHead>Details</TableHead>
          {showBarangay && <TableHead>Barangay</TableHead>}
          <TableHead className="pr-4 text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell className="pl-4">
              <When value={r.createdAt} />
            </TableCell>
            <TableCell>
              {r.user ? <Actor user={r.user} /> : <span className="font-mono text-xs">{r.email || 'System'}</span>}
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <ActionBadge action={r.action} />
                <span className="text-muted-foreground text-xs">{AUDIT_MODULE_LABELS[r.module] ?? r.module}</span>
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground max-w-64 truncate text-xs">
              {r.kind === 'login'
                ? [r.reason && (REASONS[r.reason] ?? r.reason), r.ipAddress, describeUserAgent(r.userAgent)]
                    .filter(Boolean)
                    .join(' · ')
                : r.recordId
                  ? `Record ${r.recordId.slice(0, 8)}…`
                  : '—'}
            </TableCell>
            {showBarangay && (
              <TableCell>
                <BarangayCell barangay={r.barangay} />
              </TableCell>
            )}
            <TableCell className="pr-4 text-right">
              {r.kind === 'audit' && r.hasChanges && <ViewButton onClick={() => onView(r)} />}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </>
  );
}

// ─── Page body ──────────────────────────────────────────────────────────

/**
 * Audit Trail (spec §9): tabs, filter bar, and a "View changes" diff.
 * @param scoped  barangay-admin mode — the API already limits rows to their barangay.
 */
export function AuditTrail({ scoped = false }) {
  const [params, setParams] = useListParams({ tab: 'login' });
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [viewing, setViewing] = useState(null);
  const [labels, setLabels] = useState({});
  const tab = TABS.some((t) => t.value === params.tab) ? params.tab : 'login';
  const showBarangay = !scoped;

  const common = {
    page: params.page,
    search: params.search,
    from: startOfDayISO(params.from),
    to: endOfDayISO(params.to),
    userId: params.userId,
    barangayId: scoped ? undefined : params.barangayId,
  };

  const request = {
    login: { fn: auditApi.login, q: { ...common, status: params.status } },
    admin: { fn: auditApi.list, q: { ...common, module: params.module ?? ADMIN_PANEL_MODULES.join(','), action: params.action } },
    users: { fn: auditApi.users, q: { ...common, action: params.action } },
    records: { fn: auditApi.list, q: { ...common, module: params.module ?? RECORD_MODULES.join(','), action: params.action } },
    all: { fn: auditApi.activity, q: common },
  }[tab];

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ['audit-logs', tab, request.q],
    queryFn: () => request.fn(request.q),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];

  const hasFilters = ['from', 'to', 'module', 'action', 'status', 'userId', 'barangayId', 'search'].some((k) => params[k]);
  const clearFilters = () =>
    setParams({ from: '', to: '', module: '', action: '', status: '', userId: '', barangayId: '', search: '' });

  const colCount = { login: 5, admin: 6, users: 5, records: 5, all: 5 }[tab] + (showBarangay ? 1 : 0);

  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onValueChange={(t) => setParams({ tab: t, module: undefined, action: undefined, status: undefined })}
      >
        <TabsList className="h-auto flex-wrap">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card className="gap-0 py-0">
        {/* Filter bar — spec §9.1 */}
        <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:flex-wrap xl:items-center">
          <div className="flex items-center gap-2">
            <CalendarRange className="text-muted-foreground size-4 shrink-0" />
            <Input
              type="date"
              aria-label="From date"
              className="w-full xl:w-38"
              value={params.from ?? ''}
              max={params.to || undefined}
              onChange={(e) => setParams({ from: e.target.value })}
            />
            <span className="text-muted-foreground text-xs">to</span>
            <Input
              type="date"
              aria-label="To date"
              className="w-full xl:w-38"
              value={params.to ?? ''}
              min={params.from || undefined}
              onChange={(e) => setParams({ to: e.target.value })}
            />
          </div>

          {tab === 'admin' && (
            <Select value={params.module ?? 'all'} onValueChange={(v) => setParams({ module: v })}>
              <SelectTrigger className="w-full xl:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                {ADMIN_PANEL_MODULES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {AUDIT_MODULE_LABELS[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {(tab === 'admin' || tab === 'users' || tab === 'records') && (
            <Select value={params.action ?? 'all'} onValueChange={(v) => setParams({ action: v })}>
              <SelectTrigger className="w-full xl:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                {CRUD_ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {AUDIT_ACTION_LABELS[a]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {tab === 'login' && (
            <Select value={params.status ?? 'all'} onValueChange={(v) => setParams({ status: v })}>
              <SelectTrigger className="w-full xl:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any result</SelectItem>
                <SelectItem value="success">Successful</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          )}

          <EntityCombobox
            className="xl:w-52"
            clearable
            queryKey={['users']}
            fetcher={usersApi.list}
            value={params.userId ?? null}
            initialLabel={labels.user}
            onChange={(id, item) => {
              setLabels((l) => ({ ...l, user: item?.name }));
              setParams({ userId: id });
            }}
            placeholder="All users"
            searchPlaceholder="Search user…"
            getSublabel={(u) => u.email}
          />

          {showBarangay && (
            <BarangayCombobox
              className="xl:w-52"
              clearable
              value={params.barangayId ?? null}
              initialLabel={labels.barangay}
              onChange={(id, item) => {
                setLabels((l) => ({ ...l, barangay: item?.name }));
                setParams({ barangayId: id });
              }}
              placeholder="All barangays"
            />
          )}

          <SearchInput
            className="xl:w-56"
            placeholder={tab === 'login' ? 'Search email…' : 'Search user name or email…'}
            {...search}
          />

          <div className="flex items-center gap-2 xl:ml-auto">
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <FilterX /> Clear
              </Button>
            )}
            <ExportButton
              size="sm"
              dataset={tab === 'login' ? 'login-logs' : 'audit-logs'}
              params={tab === 'all' ? common : tab === 'users' ? { ...request.q, module: 'user' } : request.q}
              label="Export CSV"
            />
          </div>
        </div>

        <Table className={cn(isFetching && !isLoading && 'opacity-60 transition-opacity')}>
          {isLoading || isError || rows.length === 0 ? (
            <TableBody>
              {isLoading ? (
                <TableSkeleton cols={colCount} />
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount}>
                    <EmptyState
                      icon={ScrollText}
                      title={isError ? 'Could not load logs' : 'No log entries'}
                      description={
                        isError ? 'Please try again.' : hasFilters ? 'Try widening the date range or clearing filters.' : 'Activity will appear here as it happens.'
                      }
                    />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          ) : tab === 'login' ? (
            <LoginTable rows={rows} showBarangay={showBarangay} />
          ) : tab === 'all' ? (
            <ActivityTable rows={rows} showBarangay={showBarangay} onView={setViewing} />
          ) : (
            <AuditTable rows={rows} showBarangay={showBarangay} showModule={tab === 'admin'} onView={setViewing} />
          )}
        </Table>
        <Pagination meta={data?.meta} onPageChange={(page) => setParams({ page })} />
      </Card>

      <p className="text-muted-foreground text-xs">
        Audit and login logs are append-only — entries cannot be edited or deleted, by anyone.
      </p>

      <ChangesDialog entry={viewing} onOpenChange={(o) => !o && setViewing(null)} />
    </div>
  );
}
