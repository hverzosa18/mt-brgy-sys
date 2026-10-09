import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Bot, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/client';
import { eligibilitiesApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EligibilityFormDialog } from '@/components/eligibility/EligibilityFormDialog';
import { EligibilityStatusBadge, ExpiryCell, SectorBadge } from '@/components/residents/badges';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Eligibility records of one resident (resident profile page). */
export function EligibilityPanel({ residentId, canWrite }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null); // null | 'new' | record
  const [deleting, setDeleting] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['eligibilities', 'resident', residentId],
    queryFn: () => eligibilitiesApi.list({ residentId, pageSize: 50 }),
    enabled: Boolean(residentId),
  });
  const records = data?.data ?? [];

  const remove = useMutation({
    mutationFn: (r) => eligibilitiesApi.remove(r.id),
    onSuccess: async (_d, r) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['eligibilities'] }),
        queryClient.invalidateQueries({ queryKey: ['residents'] }),
        queryClient.invalidateQueries({ queryKey: ['stats'] }),
      ]);
      toast.success(`${r.typeLabel} record removed`);
      setDeleting(null);
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Sectors & eligibility</CardTitle>
        <CardDescription>
          ID numbers, validity and documents per sector. Senior Citizen is added automatically at age 60.
        </CardDescription>
        {canWrite && residentId && (
          <CardAction>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing('new')}>
              <Plus /> Add
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {!residentId ? (
          <p className="text-muted-foreground text-sm">
            Save the profile first, then add PWD, Solo Parent, 4Ps and other sector records here.
          </p>
        ) : isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : records.length === 0 ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <BadgeCheck className="size-4" /> Not tagged to any sector.
          </div>
        ) : (
          <ul className="divide-y rounded-md border">
            {records.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 text-sm">
                <div className="flex min-w-40 items-center gap-2">
                  <SectorBadge sector={r.type} short={false} />
                  {r.details?.autoTagged && (
                    <span title="Added automatically">
                      <Bot className="text-muted-foreground size-3.5" />
                    </span>
                  )}
                </div>
                <div className="min-w-32 flex-1">
                  <p className="font-mono text-xs">{r.idNumber ?? <span className="text-muted-foreground font-sans">No ID number</span>}</p>
                </div>
                <div className="min-w-28">
                  <ExpiryCell date={r.expiryDate} days={r.daysToExpiry} status={r.effectiveStatus} />
                </div>
                <EligibilityStatusBadge status={r.effectiveStatus} />
                {r.documentCount > 0 && (
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <Paperclip className="size-3" /> {r.documentCount}
                  </span>
                )}
                {canWrite && (
                  <div className="ml-auto flex gap-1">
                    <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)}>
                      <Pencil />
                      <span className="sr-only">Edit</span>
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setDeleting(r)}>
                      <Trash2 />
                      <span className="sr-only">Delete</span>
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <EligibilityFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        record={editing === 'new' ? null : editing}
        residentId={residentId}
        existingTypes={records.map((r) => r.type)}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Remove ${deleting?.typeLabel} record?`}
        description="The record and its documents are deleted and the resident leaves this sector. To keep history (e.g. no longer qualifies), edit it and mark it revoked instead."
        confirmLabel="Remove record"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate(deleting)}
      />
    </Card>
  );
}
