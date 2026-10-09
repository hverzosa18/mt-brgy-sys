import { RELATIONSHIP_LABELS, RELATIONSHIPS_TO_HEAD } from '@brgy/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/client';
import { householdsApi } from '@/api/endpoints';
import { ResidentCombobox } from '@/components/EntityCombobox';
import { OptionSelect } from '@/components/OptionSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

/** Links an existing resident to the household (residents.household_id). */
export function AddMemberDialog({ open, onOpenChange, household }) {
  const queryClient = useQueryClient();
  const [residentId, setResidentId] = useState(null);
  const [relationship, setRelationship] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(true);
  const [conflict, setConflict] = useState(null); // { householdNo }

  useEffect(() => {
    if (open) {
      setResidentId(null);
      setRelationship('');
      setConflict(null);
      setUnassignedOnly(true);
    }
  }, [open]);

  const add = useMutation({
    mutationFn: ({ move }) =>
      householdsApi.addMember(household.id, { residentId, relationshipToHead: relationship || null, move }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['households', 'detail', household.id], updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['households', 'list'] }),
        queryClient.invalidateQueries({ queryKey: ['residents'] }),
        queryClient.invalidateQueries({ queryKey: ['stats'] }),
      ]);
      toast.success('Member added');
      onOpenChange(false);
    },
    onError: (error) => {
      const body = error?.response?.data;
      if (error?.response?.status === 409 && body?.details?.code === 'in_other_household') {
        return setConflict({ householdNo: body.details.householdNo, householdId: body.details.householdId });
      }
      toast.error(getErrorMessage(error));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add member to household {household?.householdNo}</DialogTitle>
          <DialogDescription>Pick a registered resident. New people must be registered as residents first.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Resident</Label>
            <ResidentCombobox
              unassignedOnly={unassignedOnly}
              value={residentId}
              onChange={(id) => {
                setResidentId(id);
                setConflict(null);
              }}
            />
            <label className="text-muted-foreground flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="accent-primary"
                checked={!unassignedOnly}
                onChange={(e) => setUnassignedOnly(!e.target.checked)}
              />
              Include residents who already belong to another household
            </label>
          </div>

          <div className="grid gap-2">
            <Label>Relationship to head</Label>
            <OptionSelect
              value={relationship}
              onChange={setRelationship}
              options={RELATIONSHIPS_TO_HEAD.filter((r) => r !== 'head')}
              labels={RELATIONSHIP_LABELS}
            />
          </div>

          {conflict && (
            <div className="border-gold/50 bg-gold/10 rounded-md border px-3 py-2.5 text-sm">
              This resident is currently in household{' '}
              <Link to={`/brgy/households/${conflict.householdId}`} target="_blank" className="font-semibold underline">
                {conflict.householdNo}
              </Link>
              . Moving them will remove them from that household
              {` (and clear its head if they were the head)`}.
            </div>
          )}

          <p className="text-muted-foreground text-xs">
            Not registered yet?{' '}
            <Link to="/brgy/residents/new" className="text-primary underline">
              Register a new resident
            </Link>
            , then come back to add them.
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!residentId || add.isPending} onClick={() => add.mutate({ move: Boolean(conflict) })}>
            {add.isPending ? <Loader2 className="animate-spin" /> : <UserPlus />}
            {conflict ? 'Move to this household' : 'Add member'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
