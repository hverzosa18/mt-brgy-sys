import { AUDIT_ACTION_LABELS, AUDIT_MODULE_LABELS } from '@brgy/shared';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { auditApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, describeUserAgent, formatDateTime } from '@/lib/utils';

const humanize = (key) => {
  if (key === '_meta') return 'Notes';
  const last = key.includes('.') ? key.slice(key.lastIndexOf('.') + 1) : key; // profile.bloodType → bloodType
  return last
    .replace(/Url$/, '')
    .replace(/Id$/, ' ID')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
};

const show = (v) => {
  if (v === undefined) return null;
  if (v === null || v === '') return <span className="text-muted-foreground italic">empty</span>;
  if (typeof v === 'object') return <code className="text-xs break-all">{JSON.stringify(v)}</code>;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
  return String(v);
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Bookkeeping fields that change on every write and only add noise.
const NOISE = new Set(['updatedAt', 'age', 'fullName', 'hasPhoto', 'hasValidId']);

function DiffTable({ oldValues, newValues, showUnchanged }) {
  const rows = useMemo(() => {
    const keys = [...new Set([...Object.keys(oldValues ?? {}), ...Object.keys(newValues ?? {})])];
    return keys
      .map((key) => {
        const before = oldValues ? oldValues[key] : undefined;
        const after = newValues ? newValues[key] : undefined;
        let state = 'same';
        if (!oldValues) state = 'added';
        else if (!newValues) state = 'removed';
        else if (!same(before, after)) state = 'changed';
        return { key, before, after, state };
      })
      .sort((a, b) => (a.state === 'same') - (b.state === 'same'));
  }, [oldValues, newValues]);

  const visible = rows.filter((r) => showUnchanged || r.state !== 'same' || !oldValues || !newValues);
  const hidden = rows.length - visible.length;

  if (!rows.length) return <p className="text-muted-foreground py-6 text-center text-sm">No field values were recorded.</p>;

  return (
    <div className="overflow-hidden rounded-md border">
      <div className="bg-muted/60 text-muted-foreground grid grid-cols-[minmax(110px,0.8fr)_1fr_1fr] text-xs font-semibold tracking-wide uppercase">
        <div className="px-3 py-2">Field</div>
        <div className="border-l px-3 py-2">Before</div>
        <div className="border-l px-3 py-2">After</div>
      </div>
      {visible.map((r) => (
        <div
          key={r.key}
          className={cn(
            'grid grid-cols-[minmax(110px,0.8fr)_1fr_1fr] border-t text-sm',
            r.state === 'same' && 'text-muted-foreground',
            NOISE.has(r.key) && 'opacity-60'
          )}
        >
          <div className="px-3 py-2 font-medium">{humanize(r.key)}</div>
          <div className={cn('min-w-0 border-l px-3 py-2 break-words', r.state === 'changed' && 'bg-destructive/[0.06] line-through decoration-destructive/40', r.state === 'removed' && 'bg-destructive/[0.06]')}>
            {show(r.before)}
          </div>
          <div className={cn('min-w-0 border-l px-3 py-2 break-words', (r.state === 'changed' || r.state === 'added') && 'bg-success/[0.08] font-medium text-foreground')}>
            {show(r.after)}
          </div>
        </div>
      ))}
      {hidden > 0 && (
        <p className="text-muted-foreground border-t px-3 py-2 text-xs">
          {hidden} unchanged field{hidden === 1 ? '' : 's'} hidden
        </p>
      )}
    </div>
  );
}

function JsonPane({ title, value }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{title}</p>
      <pre className="bg-muted/50 max-h-96 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed">
        {value ? JSON.stringify(value, null, 2) : 'null'}
      </pre>
    </div>
  );
}

/**
 * "View changes" (spec §9.3): side-by-side comparison of oldValues and newValues.
 * Accepts a list row; if it lacks the values (All Activity rows), the full entry is fetched.
 */
export function ChangesDialog({ entry, onOpenChange }) {
  const [showUnchanged, setShowUnchanged] = useState(false);
  const needsFetch = !!entry && !('oldValues' in entry);
  const { data: fetched, isLoading } = useQuery({
    queryKey: ['audit-logs', 'detail', entry?.id],
    queryFn: () => auditApi.get(entry.id),
    enabled: needsFetch,
  });
  const e = needsFetch ? fetched : entry;

  return (
    <Dialog open={!!entry} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {entry && (
              <>
                <Badge variant="secondary">{AUDIT_MODULE_LABELS[entry.module] ?? entry.module}</Badge>
                {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {entry && (
              <>
                {formatDateTime(entry.createdAt)} · by {entry.user?.name ?? 'System'}
                {entry.barangay && ` · Brgy. ${entry.barangay.name}`}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {needsFetch && isLoading ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
            <Loader2 className="size-4 animate-spin" /> Loading changes…
          </div>
        ) : e ? (
          <Tabs defaultValue="diff">
            <div className="flex items-center justify-between gap-2">
              <TabsList>
                <TabsTrigger value="diff">Changes</TabsTrigger>
                <TabsTrigger value="json">Raw JSON</TabsTrigger>
              </TabsList>
              {e.oldValues && e.newValues && (
                <Button variant="ghost" size="sm" onClick={() => setShowUnchanged((v) => !v)}>
                  {showUnchanged ? 'Hide unchanged' : 'Show all fields'}
                </Button>
              )}
            </div>
            <TabsContent value="diff" className="mt-2">
              <DiffTable oldValues={e.oldValues} newValues={e.newValues} showUnchanged={showUnchanged} />
            </TabsContent>
            <TabsContent value="json" className="mt-2">
              <div className="grid gap-3 md:grid-cols-2">
                <JsonPane title="Old values" value={e.oldValues} />
                <JsonPane title="New values" value={e.newValues} />
              </div>
            </TabsContent>
            <dl className="text-muted-foreground mt-4 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-3">
              <div>
                <dt className="font-semibold">Record ID</dt>
                <dd className="font-mono break-all">{e.recordId ?? '—'}</dd>
              </div>
              <div>
                <dt className="font-semibold">IP address</dt>
                <dd className="font-mono">{e.ipAddress ?? '—'}</dd>
              </div>
              <div>
                <dt className="font-semibold">Device</dt>
                <dd>{describeUserAgent(e.userAgent)}</dd>
              </div>
            </dl>
          </Tabs>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
