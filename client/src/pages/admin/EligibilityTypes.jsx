import { AUTO_RULE_FIELD_LABELS, CIVIL_STATUS_LABELS, SEX_LABELS } from '@brgy/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, Loader2, Pencil, Play, Plus, Tags } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/client';
import { eligibilityTypesApi } from '@/api/endpoints';
import { EligibilityTypeDialog } from '@/components/eligibility/EligibilityTypeDialog';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useEligibilityTypes } from '@/hooks/useEligibilityTypes';
import { formatNumber } from '@/lib/utils';

function describeRule(rule) {
  if (!rule) return null;
  const value =
    rule.field === 'sex' ? SEX_LABELS[rule.value] : rule.field === 'civilStatus' ? CIVIL_STATUS_LABELS[rule.value] : rule.value;
  return `${AUTO_RULE_FIELD_LABELS[rule.field]} ${rule.operator === '=' ? 'is' : rule.operator} ${value}`;
}

export default function AdminEligibilityTypes() {
  const queryClient = useQueryClient();
  const { types, isLoading } = useEligibilityTypes({ includeInactive: true });
  const [editing, setEditing] = useState(null); // null | 'new' | type
  const [lastRun, setLastRun] = useState(null);

  const run = useMutation({
    mutationFn: eligibilityTypesApi.runJob,
    onSuccess: async (r) => {
      setLastRun(r);
      await queryClient.invalidateQueries({ queryKey: ['eligibility-types'] });
      if (r.skipped) return toast.info('Another run is in progress — try again shortly.');
      const tagged = Object.values(r.autoTagged ?? {}).reduce((a, b) => a + b, 0);
      toast.success(`Done: ${tagged} auto-tagged, ${r.expired} expired, ${r.renewalsDue} renewals due.`);
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Sectors"
        description="Eligibility types used by every barangay. Add a sector or change its fields here — no redeploy needed."
        actions={
          <>
            <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>
              {run.isPending ? <Loader2 className="animate-spin" /> : <Play />} Run nightly job now
            </Button>
            <Button onClick={() => setEditing('new')}>
              <Plus /> New sector
            </Button>
          </>
        }
      />

      {lastRun && !lastRun.skipped && (
        <p className="text-muted-foreground text-sm">
          Last manual run ({lastRun.date}): auto-tagged{' '}
          {Object.entries(lastRun.autoTagged ?? {})
            .map(([k, v]) => `${v} ${k}`)
            .join(', ') || 'none'}{' '}
          · {lastRun.expired} marked expired · {lastRun.sectorsResynced} residents re-synced · {lastRun.renewalsDue} renewals due in{' '}
          {lastRun.barangaysWithRenewals} barangay(s).
        </p>
      )}

      <Card className="gap-0 py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Sector</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Automatic tagging</TableHead>
              <TableHead>Extra fields</TableHead>
              <TableHead>ID validity</TableHead>
              <TableHead className="text-right">Records</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12 pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeleton cols={8} />
            ) : types.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8}>
                  <EmptyState icon={Tags} title="No sectors configured" />
                </TableCell>
              </TableRow>
            ) : (
              types.map((t) => (
                <TableRow key={t.code}>
                  <TableCell className="pl-4">
                    <p className="font-medium">{t.label}</p>
                    {t.description && <p className="text-muted-foreground max-w-72 truncate text-xs">{t.description}</p>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{t.code}</TableCell>
                  <TableCell>
                    {t.autoRule ? (
                      <span className="flex items-center gap-1.5 text-sm">
                        <Bot className="text-primary size-4" /> {describeRule(t.autoRule)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Manual</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {t.detailFields.length ? t.detailFields.map((f) => f.label).join(', ') : '—'}
                  </TableCell>
                  <TableCell>{t.validityYears ? `${t.validityYears} yr${t.validityYears > 1 ? 's' : ''}` : '—'}</TableCell>
                  <TableCell className="tabular text-right">{formatNumber(t.usage)}</TableCell>
                  <TableCell>{t.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="muted">Hidden</Badge>}</TableCell>
                  <TableCell className="pr-4">
                    <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(t)}>
                      <Pencil />
                      <span className="sr-only">Edit</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <p className="text-muted-foreground text-xs">
        Hidden sectors disappear from forms and filters but keep their existing records. The nightly job runs at 01:15
        (Asia/Manila) and on server start: it applies automatic rules, marks expired IDs, and counts renewals due within 30
        days.
      </p>

      <EligibilityTypeDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} type={editing === 'new' ? null : editing} />
    </div>
  );
}
