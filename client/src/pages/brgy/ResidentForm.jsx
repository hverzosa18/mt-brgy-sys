import {
  ageFrom,
  BLOOD_TYPES,
  CIVIL_STATUS_LABELS,
  CIVIL_STATUSES,
  EDUCATION_LABELS,
  EDUCATION_LEVELS,
  EMPLOYMENT_LABELS,
  EMPLOYMENT_STATUSES,
  INCOME_BRACKETS,
  INCOME_LABELS,
  MANUAL_SECTORS,
  RELATIONSHIP_LABELS,
  RESIDENT_STATUS_LABELS,
  RESIDENT_STATUSES,
  residentCreateSchema,
  SECTOR_LABELS,
  SENIOR_AGE,
  SEX_LABELS,
  SEX_OPTIONS,
} from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Home, Loader2, Save, Trash2, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { applyServerErrors, getErrorMessage } from '@/api/client';
import { residentsApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { OptionSelect } from '@/components/OptionSelect';
import { PageHeader } from '@/components/PageHeader';
import { ResidentStatusBadge, SectorBadges } from '@/components/residents/badges';
import { ResidentFileCard } from '@/components/residents/ResidentFileCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { cn, formatDateTime } from '@/lib/utils';

// ─── Form value mapping ─────────────────────────────────────────────────

const EMPTY = {
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: '',
  sex: '',
  birthDate: '',
  birthPlace: '',
  civilStatus: '',
  contact: '',
  email: '',
  occupation: '',
  education: '',
  address: '',
  status: 'active',
  sectors: [],
  profile: {
    religion: '',
    nationality: 'Filipino',
    bloodType: '',
    incomeBracket: '',
    employmentStatus: '',
    isRegisteredVoter: null,
    precinctNo: '',
  },
};

/** API record → form values (nulls become "" so inputs stay controlled). */
function toFormValues(r) {
  const out = { ...EMPTY, profile: { ...EMPTY.profile } };
  for (const key of Object.keys(EMPTY)) {
    if (key === 'profile' || key === 'sectors') continue;
    out[key] = r[key] ?? '';
  }
  out.status = r.status ?? 'active';
  out.sectors = (r.sectors ?? []).filter((s) => MANUAL_SECTORS.includes(s));
  for (const key of Object.keys(EMPTY.profile)) {
    const v = r.profile?.[key];
    out.profile[key] = key === 'isRegisteredVoter' ? (v ?? null) : (v ?? '');
  }
  return out;
}

// ─── Small field helpers ────────────────────────────────────────────────

function TextField({ control, name, label, description, className, ...props }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...props} {...field} value={field.value ?? ''} />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function SelectField({ control, name, label, options, labels, placeholder, allowNone = true, className, disabled }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <OptionSelect
              value={field.value}
              onChange={field.onChange}
              options={options}
              labels={labels}
              placeholder={placeholder}
              allowNone={allowNone}
              disabled={disabled}
              aria-invalid={!!fieldState.error}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function Section({ title, description, children }) {
  return (
    <Card className="gap-5">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</CardContent>
    </Card>
  );
}

function SectorToggles({ value = [], onChange, age, disabled }) {
  const toggle = (s) => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s]);
  const isSenior = age != null && age >= SENIOR_AGE;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <span
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm',
            isSenior ? 'border-gold bg-gold/20 text-gold-foreground' : 'text-muted-foreground border-dashed'
          )}
          title="Set automatically from the birth date"
        >
          {isSenior && <Check className="size-3.5" />}
          {SECTOR_LABELS.senior}
          <span className="text-[10px] tracking-wide uppercase opacity-70">auto</span>
        </span>
        {MANUAL_SECTORS.map((s) => {
          const on = value.includes(s);
          return (
            <button
              key={s}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              onClick={() => toggle(s)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-60',
                on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'
              )}
            >
              {on && <Check className="size-3.5" />}
              {SECTOR_LABELS[s]}
            </button>
          );
        })}
      </div>
      <p className="text-muted-foreground text-xs">
        Senior Citizen is tagged automatically at age {SENIOR_AGE}. ID numbers, expiry dates and documents for each sector
        arrive with the Eligibility module (Phase 5).
      </p>
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────

export default function ResidentFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = useAuth();
  const readOnly = !canWrite;

  const [pendingPhoto, setPendingPhoto] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const [duplicate, setDuplicate] = useState(null); // { message, residentId, values }
  const [deleting, setDeleting] = useState(false);
  const skipBlock = useRef(false);

  const { data: resident, isLoading, isError } = useQuery({
    queryKey: ['residents', 'detail', id],
    queryFn: () => residentsApi.get(id),
    enabled: !isNew,
  });

  const form = useForm({ resolver: zodResolver(residentCreateSchema), defaultValues: EMPTY });
  useEffect(() => {
    if (resident) form.reset(toFormValues(resident));
  }, [resident, form]);

  const birthDate = useWatch({ control: form.control, name: 'birthDate' });
  const manualSectors = useWatch({ control: form.control, name: 'sectors' });
  const liveAge = /^\d{4}-\d{2}-\d{2}$/.test(birthDate ?? '') ? ageFrom(birthDate) : null;
  const liveSectors = [...(liveAge != null && liveAge >= 60 ? ['senior'] : []), ...(manualSectors ?? [])];

  const isDirty = form.formState.isDirty || Boolean(pendingPhoto || pendingId);

  // Warn before leaving with unsaved changes.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !skipBlock.current && isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  const refreshCaches = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['residents', 'list'] }),
      queryClient.invalidateQueries({ queryKey: ['stats'] }),
    ]);

  const save = useMutation({
    mutationFn: async ({ values, allowDuplicate }) => {
      if (!isNew) return { resident: await residentsApi.update(id, values, { allowDuplicate }) };
      const created = await residentsApi.create(values, { allowDuplicate });
      const failed = [];
      for (const [kind, file] of [
        ['photo', pendingPhoto],
        ['valid-id', pendingId],
      ]) {
        if (!file) continue;
        try {
          await residentsApi.uploadFile(created.id, kind, file);
        } catch {
          failed.push(kind === 'photo' ? 'photo' : 'valid ID');
        }
      }
      return { resident: created, failed };
    },
    onSuccess: async ({ resident: saved, failed }) => {
      setDuplicate(null);
      await refreshCaches();
      if (isNew) {
        toast.success(`${saved.fullName} registered`);
        if (failed?.length) toast.warning(`Profile saved, but the ${failed.join(' and ')} could not be uploaded. Try again from the profile.`);
        skipBlock.current = true;
        setPendingPhoto(null);
        setPendingId(null);
        navigate(`/brgy/residents/${saved.id}`, { replace: true });
      } else {
        queryClient.setQueryData(['residents', 'detail', id], saved);
        form.reset(toFormValues(saved));
        toast.success('Changes saved');
      }
    },
    onError: (error, { values }) => {
      const body = error?.response?.data;
      if (error?.response?.status === 409 && body?.details?.code === 'possible_duplicate') {
        return setDuplicate({ message: body.message, residentId: body.details.residentId, values });
      }
      if (!applyServerErrors(error, form.setError)) toast.error(getErrorMessage(error));
    },
  });

  const remove = useMutation({
    mutationFn: () => residentsApi.remove(id),
    onSuccess: async () => {
      await refreshCaches();
      toast.success(`${resident.fullName} removed`);
      skipBlock.current = true;
      navigate('/brgy/residents', { replace: true });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  // Household membership and relationship are managed on the household page.
  const onSubmit = ({ relationshipToHead: _ignored, ...values }) => save.mutate({ values });
  const onInvalid = () => toast.error('Please fix the highlighted fields.');

  const onFileChanged = (updated) => {
    queryClient.setQueryData(['residents', 'detail', id], updated);
    queryClient.invalidateQueries({ queryKey: ['residents', 'list'] });
  };

  if (!isNew && isError) {
    return (
      <EmptyState
        icon={UserRound}
        title="Resident not found"
        description="The profile may have been deleted, or it belongs to another barangay."
        action={
          <Button asChild variant="outline">
            <Link to="/brgy/residents">Back to residents</Link>
          </Button>
        }
      />
    );
  }

  const title = isNew ? 'New resident' : (resident?.fullName ?? ' ');
  const c = form.control;

  return (
    <div className="space-y-6 pb-20">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link to="/brgy/residents">
          <ArrowLeft /> Residents
        </Link>
      </Button>

      {!isNew && isLoading ? (
        <Skeleton className="h-14 w-72" />
      ) : (
        <PageHeader
          eyebrow={isNew ? 'Register' : 'Resident profile'}
          title={title}
          description={
            isNew
              ? 'Fields marked * are required. Everything else can be completed later.'
              : `Last updated ${formatDateTime(resident?.updatedAt)}`
          }
          actions={
            !isNew &&
            canWrite && (
              <Button variant="outline" onClick={() => setDeleting(true)}>
                <Trash2 /> Delete
              </Button>
            )
          }
        />
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} noValidate>
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            {/* Left column: photo, summary, valid ID */}
            <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
              <Card className="gap-4 py-5">
                <CardContent className="space-y-4 px-5">
                  <ResidentFileCard
                    kind="photo"
                    resident={resident}
                    pending={pendingPhoto}
                    onPendingChange={setPendingPhoto}
                    onUploaded={onFileChanged}
                    readOnly={readOnly}
                  />
                  <dl className="space-y-2 border-t pt-4 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Age</dt>
                      <dd className="tabular font-medium">{liveAge ?? '—'}</dd>
                    </div>
                    {!isNew && resident && (
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Status</dt>
                        <dd>
                          <ResidentStatusBadge status={resident.status} />
                        </dd>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <dt className="text-muted-foreground">Sectors</dt>
                      <dd>
                        <SectorBadges sectors={liveSectors} />
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
              <Card className="py-5">
                <CardContent className="px-5">
                  <ResidentFileCard
                    kind="valid-id"
                    resident={resident}
                    pending={pendingId}
                    onPendingChange={setPendingId}
                    onUploaded={onFileChanged}
                    readOnly={readOnly}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Right column: the profile form */}
            <fieldset disabled={readOnly || save.isPending} className="min-w-0 space-y-6">
              {readOnly && (
                <div className="bg-muted text-muted-foreground rounded-md border px-4 py-2.5 text-sm">
                  You have view-only access. Ask your barangay admin for a staff account to make changes.
                </div>
              )}

              <Section title="Personal information">
                <TextField control={c} name="firstName" label="First name *" autoComplete="off" className="lg:col-span-1" />
                <TextField control={c} name="middleName" label="Middle name" autoComplete="off" />
                <TextField control={c} name="lastName" label="Last name *" autoComplete="off" />
                <TextField control={c} name="suffix" label="Suffix" placeholder="Jr., Sr., III" autoComplete="off" />
                <SelectField control={c} name="sex" label="Sex *" options={SEX_OPTIONS} labels={SEX_LABELS} allowNone={false} placeholder="Select" disabled={readOnly} />
                <TextField
                  control={c}
                  name="birthDate"
                  label="Birth date *"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  min="1900-01-01"
                />
                <TextField control={c} name="birthPlace" label="Birth place" className="sm:col-span-2" />
                <SelectField control={c} name="civilStatus" label="Civil status" options={CIVIL_STATUSES} labels={CIVIL_STATUS_LABELS} disabled={readOnly} />
                <SelectField
                  control={c}
                  name="status"
                  label="Record status"
                  options={RESIDENT_STATUSES}
                  labels={RESIDENT_STATUS_LABELS}
                  allowNone={false}
                  disabled={readOnly}
                />
                <TextField control={c} name="profile.nationality" label="Nationality" />
                <TextField control={c} name="profile.religion" label="Religion" />
              </Section>

              <Section title="Contact & address">
                <TextField control={c} name="contact" label="Mobile / phone" inputMode="tel" placeholder="09XX XXX XXXX" />
                <TextField control={c} name="email" label="Email" type="email" className="lg:col-span-1" />
                <TextField control={c} name="address" label="Address" placeholder="House no., street, purok / sitio" className="sm:col-span-2" />
                <div className="bg-muted/40 flex flex-wrap items-center gap-3 rounded-md border px-3 py-2.5 text-sm sm:col-span-2">
                  <Home className="text-muted-foreground size-4 shrink-0" />
                  {resident?.household ? (
                    <span>
                      {resident.isHead ? 'Head of ' : 'Member of '}
                      <Link to={`/brgy/households/${resident.household.id}`} className="text-primary font-medium underline">
                        household {resident.household.householdNo}
                      </Link>
                      {resident.relationshipToHead && !resident.isHead && (
                        <span className="text-muted-foreground"> · {RELATIONSHIP_LABELS[resident.relationshipToHead]}</span>
                      )}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      Not in a household yet.{' '}
                      {!isNew && (
                        <Link to="/brgy/households" className="text-primary underline">
                          Add them from Households
                        </Link>
                      )}
                    </span>
                  )}
                </div>
              </Section>

              <Section title="Education & livelihood">
                <SelectField control={c} name="education" label="Highest education" options={EDUCATION_LEVELS} labels={EDUCATION_LABELS} className="sm:col-span-2" disabled={readOnly} />
                <TextField control={c} name="occupation" label="Occupation" className="sm:col-span-2" />
                <SelectField control={c} name="profile.employmentStatus" label="Employment status" options={EMPLOYMENT_STATUSES} labels={EMPLOYMENT_LABELS} className="sm:col-span-2" disabled={readOnly} />
                <SelectField control={c} name="profile.incomeBracket" label="Monthly income" options={INCOME_BRACKETS} labels={INCOME_LABELS} className="sm:col-span-2" disabled={readOnly} />
              </Section>

              <Section title="Health & civic">
                <SelectField control={c} name="profile.bloodType" label="Blood type" options={BLOOD_TYPES} disabled={readOnly} />
                <FormField
                  control={c}
                  name="profile.isRegisteredVoter"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Registered voter</FormLabel>
                      <FormControl>
                        <OptionSelect
                          value={field.value === true ? 'yes' : field.value === false ? 'no' : ''}
                          onChange={(v) => field.onChange(v === 'yes' ? true : v === 'no' ? false : null)}
                          options={['yes', 'no']}
                          labels={{ yes: 'Yes', no: 'No' }}
                          noneLabel="Unknown"
                          disabled={readOnly}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <TextField control={c} name="profile.precinctNo" label="Precinct no." className="sm:col-span-2 lg:col-span-1" />
              </Section>

              <Card className="gap-5">
                <CardHeader>
                  <CardTitle>Sectors</CardTitle>
                  <CardDescription>Used for the sector filter, dashboard counts, and later for eligibility records.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={c}
                    name="sectors"
                    render={({ field }) => (
                      <SectorToggles value={field.value} onChange={field.onChange} age={liveAge} disabled={readOnly} />
                    )}
                  />
                </CardContent>
              </Card>
            </fieldset>
          </div>

          {/* Save bar */}
          {canWrite && (
            <div
              className={cn(
                'bg-background/90 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur transition-transform lg:left-64',
                isDirty || isNew ? 'translate-y-0' : 'translate-y-full'
              )}
            >
              <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
                {isDirty && <Badge variant="gold" className="mr-auto">Unsaved changes</Badge>}
                <Button
                  type="button"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() => (isNew ? navigate('/brgy/residents') : (form.reset(toFormValues(resident)), setPendingPhoto(null), setPendingId(null)))}
                >
                  {isNew ? 'Cancel' : 'Discard'}
                </Button>
                <Button type="submit" disabled={save.isPending || (!isNew && !form.formState.isDirty)}>
                  {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
                  {isNew ? 'Register resident' : 'Save changes'}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Form>

      <ConfirmDialog
        open={!!duplicate}
        onOpenChange={(o) => !o && setDuplicate(null)}
        title="Possible duplicate"
        description={
          <>
            {duplicate?.message}{' '}
            <Link to={`/brgy/residents/${duplicate?.residentId}`} target="_blank" className="text-primary underline">
              Open the existing profile
            </Link>{' '}
            to check, or save anyway if this is a different person.
          </>
        }
        confirmLabel="Save anyway"
        loading={save.isPending}
        onConfirm={() => save.mutate({ values: duplicate.values, allowDuplicate: true })}
      />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${resident?.fullName}?`}
        description="The profile is hidden from lists and searches but kept in the database so the activity log stays complete. To record a death or move-out, change the record status instead."
        confirmLabel="Delete resident"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to this profile will be lost."
        confirmLabel="Leave page"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </div>
  );
}
