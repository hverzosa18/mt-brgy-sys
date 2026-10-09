import {
  DWELLING_LABELS,
  ELECTRICITY_LABELS,
  INCOME_LABELS,
  RELATIONSHIP_LABELS,
  RELATIONSHIPS_TO_HEAD,
  SEX_LABELS,
  WATER_LABELS,
} from '@brgy/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Crown, Home, MoreHorizontal, Pencil, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/client';
import { householdsApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { AddMemberDialog } from '@/components/households/AddMemberDialog';
import { HouseholdFormDialog } from '@/components/households/HouseholdFormDialog';
import { OptionSelect } from '@/components/OptionSelect';
import { PageHeader } from '@/components/PageHeader';
import { ResidentStatusBadge, SectorBadges } from '@/components/residents/badges';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime, initials } from '@/lib/utils';
import { householdAddress } from './Households';

function Fact({ label, value }) {
  return (
    <div className="space-y-1">
      <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="text-sm">{value || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}

export default function HouseholdDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null); // member
  const [deleting, setDeleting] = useState(false);

  const key = ['households', 'detail', id];
  const { data: h, isLoading, isError } = useQuery({ queryKey: key, queryFn: () => householdsApi.get(id) });

  const afterChange = async (updated, message) => {
    if (updated) queryClient.setQueryData(key, updated);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['households', 'list'] }),
      queryClient.invalidateQueries({ queryKey: ['residents'] }),
      queryClient.invalidateQueries({ queryKey: ['stats'] }),
    ]);
    if (message) toast.success(message);
  };

  const memberAction = useMutation({
    mutationFn: ({ type, member, relationshipToHead }) => {
      if (type === 'head') return householdsApi.setHead(id, member.id);
      if (type === 'remove') return householdsApi.removeMember(id, member.id);
      return householdsApi.updateMember(id, member.id, { relationshipToHead });
    },
    onSuccess: (updated, { type, member }) => {
      setRemoving(null);
      afterChange(
        updated,
        type === 'head' ? `${member.fullName} is now the household head` : type === 'remove' ? `${member.fullName} removed from household` : null
      );
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: () => householdsApi.remove(id),
    onSuccess: async () => {
      await afterChange(null, `Household ${h.householdNo} deleted`);
      navigate('/brgy/households', { replace: true });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  if (isError) {
    return (
      <EmptyState
        icon={Home}
        title="Household not found"
        action={
          <Button asChild variant="outline">
            <Link to="/brgy/households">Back to households</Link>
          </Button>
        }
      />
    );
  }

  const members = h?.members ?? [];

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link to="/brgy/households">
          <ArrowLeft /> Households
        </Link>
      </Button>

      {isLoading ? (
        <Skeleton className="h-14 w-72" />
      ) : (
        <PageHeader
          eyebrow="Household"
          title={`Household ${h.householdNo}`}
          description={[householdAddress(h), h.landmark && `near ${h.landmark}`].filter(Boolean).join(' · ') || 'No address recorded'}
          actions={
            canWrite && (
              <>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Edit details
                </Button>
                <Button variant="outline" onClick={() => setDeleting(true)}>
                  <Trash2 /> Delete
                </Button>
              </>
            )
          }
        />
      )}

      <Card className="py-5">
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              <Fact label="Head" value={h.head?.fullName} />
              <Fact label="Dwelling" value={DWELLING_LABELS[h.dwellingType]} />
              <Fact label="Water source" value={WATER_LABELS[h.waterSource]} />
              <Fact label="Electricity" value={ELECTRICITY_LABELS[h.electricitySource]} />
              <Fact label="Monthly income" value={INCOME_LABELS[h.monthlyIncomeRange]} />
            </dl>
          )}
        </CardContent>
      </Card>

      <Card className="gap-0 pb-0">
        <CardHeader className="border-b pb-4">
          <CardTitle className="flex items-center gap-2">
            <Users className="text-primary size-4" /> Members
            {h && <Badge variant="secondary">{h.memberCount}</Badge>}
          </CardTitle>
          <CardDescription>Residents linked to this household. The head is listed first.</CardDescription>
          {canWrite && (
            <CardAction>
              <Button size="sm" onClick={() => setAdding(true)} disabled={!h}>
                <UserPlus /> Add member
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="px-0">
          {!isLoading && members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No members yet"
              description="Add registered residents to this household and choose its head."
              action={
                canWrite && (
                  <Button size="sm" onClick={() => setAdding(true)}>
                    <UserPlus /> Add member
                  </Button>
                )
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Name</TableHead>
                  <TableHead>Relationship</TableHead>
                  <TableHead>Age / Sex</TableHead>
                  <TableHead>Sectors</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-6" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const isHead = m.id === h.headId;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="pl-6">
                        <Link to={`/brgy/residents/${m.id}`} className="flex items-center gap-3 hover:underline">
                          <Avatar className="size-8">
                            <AvatarFallback className={isHead ? 'bg-gold/30 text-gold-foreground' : 'bg-secondary text-secondary-foreground'}>
                              {initials(`${m.firstName} ${m.lastName}`)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{m.fullName}</span>
                          {isHead && (
                            <Badge variant="gold">
                              <Crown /> Head
                            </Badge>
                          )}
                        </Link>
                      </TableCell>
                      <TableCell className="min-w-44">
                        {canWrite && !isHead ? (
                          <OptionSelect
                            className="h-8"
                            value={m.relationshipToHead}
                            onChange={(v) => memberAction.mutate({ type: 'relation', member: m, relationshipToHead: v || null })}
                            options={RELATIONSHIPS_TO_HEAD.filter((r) => r !== 'head')}
                            labels={RELATIONSHIP_LABELS}
                            disabled={memberAction.isPending}
                          />
                        ) : (
                          RELATIONSHIP_LABELS[m.relationshipToHead] ?? <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="tabular">
                        {m.age} <span className="text-muted-foreground">· {SEX_LABELS[m.sex]?.[0]}</span>
                      </TableCell>
                      <TableCell>
                        <SectorBadges sectors={m.sectors} />
                      </TableCell>
                      <TableCell>
                        <ResidentStatusBadge status={m.status} />
                      </TableCell>
                      <TableCell className="pr-6">
                        {canWrite && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-8">
                                <MoreHorizontal />
                                <span className="sr-only">Member actions</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {!isHead && (
                                <DropdownMenuItem onSelect={() => memberAction.mutate({ type: 'head', member: m })}>
                                  <Crown /> Make household head
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onSelect={() => navigate(`/brgy/residents/${m.id}`)}>
                                <Pencil /> Open profile
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(m)}>
                                <UserMinus /> Remove from household
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {h && <p className="text-muted-foreground text-xs">Last updated {formatDateTime(h.updatedAt)}</p>}

      {h && (
        <>
          <HouseholdFormDialog open={editing} onOpenChange={setEditing} household={h} onSaved={(u) => queryClient.setQueryData(key, u)} />
          <AddMemberDialog open={adding} onOpenChange={setAdding} household={h} />
        </>
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.fullName} from this household?`}
        description={
          removing?.id === h?.headId
            ? 'They are the household head — the household will have no head until you choose a new one. Their resident profile is not deleted.'
            : 'Their resident profile is not deleted; they just won’t be listed as a member here.'
        }
        confirmLabel="Remove member"
        destructive
        loading={memberAction.isPending}
        onConfirm={() => memberAction.mutate({ type: 'remove', member: removing })}
      />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete household ${h?.householdNo}?`}
        description={`All ${h?.memberCount ?? 0} member(s) are unlinked (their resident profiles stay). The household is kept in the database for the activity log, and its number becomes available again.`}
        confirmLabel="Delete household"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
