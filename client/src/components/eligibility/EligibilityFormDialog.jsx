import {
  eligibilityCreateSchema,
  eligibilityUpdateSchema,
  MAX_ELIGIBILITY_DOCUMENTS,
  UPLOAD_MAX_BYTES,
  VALID_ID_MIME_TYPES,
} from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Loader2, Paperclip, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { applyServerErrors, getErrorMessage } from '@/api/client';
import { eligibilitiesApi } from '@/api/endpoints';
import { ResidentCombobox } from '@/components/EntityCombobox';
import { OptionSelect } from '@/components/OptionSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useEligibilityTypes } from '@/hooks/useEligibilityTypes';
import { addYearsISO, openFetchedFile } from '@/lib/utils';

const EMPTY = { residentId: '', type: '', idNumber: '', issuedDate: '', expiryDate: '', status: 'active', details: {} };

function toValues(r) {
  const details = {};
  for (const [k, v] of Object.entries(r.details ?? {})) if (k !== 'autoTagged') details[k] = v ?? '';
  return {
    residentId: r.residentId,
    type: r.type,
    idNumber: r.idNumber ?? '',
    issuedDate: r.issuedDate ?? '',
    expiryDate: r.expiryDate ?? '',
    status: r.status === 'revoked' ? 'revoked' : 'active',
    details,
  };
}

function checkFile(file) {
  if (!VALID_ID_MIME_TYPES.includes(file.type)) return 'Use a JPG, PNG, WEBP or PDF file.';
  if (file.size > UPLOAD_MAX_BYTES) return 'File is too large (max 5 MB).';
  return null;
}

/** Field rendered from the sector's configured detailFields. */
function DetailField({ control, field: def, disabled }) {
  return (
    <FormField
      control={control}
      name={`details.${def.key}`}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{def.label}</FormLabel>
          <FormControl>
            {def.type === 'select' ? (
              <OptionSelect
                value={field.value ?? ''}
                onChange={field.onChange}
                options={(def.options ?? []).map((o) => o.value)}
                labels={Object.fromEntries((def.options ?? []).map((o) => [o.value, o.label]))}
                disabled={disabled}
              />
            ) : (
              <Input
                type={def.type === 'number' ? 'number' : 'text'}
                min={def.type === 'number' ? 0 : undefined}
                inputMode={def.type === 'number' ? 'decimal' : undefined}
                {...field}
                value={field.value ?? ''}
              />
            )}
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Create / edit an eligibility record (spec §5.6). PWD, Solo Parent and any configured sector
 * share this form; their extra fields come from the type's detailFields.
 *
 * @param residentId     fixes the resident (resident profile); otherwise a picker is shown
 * @param existingTypes  type codes the resident already has (hidden from the type list)
 */
export function EligibilityFormDialog({ open, onOpenChange, record, residentId, existingTypes = [], defaultType, onSaved }) {
  const isEdit = Boolean(record);
  const queryClient = useQueryClient();
  const { types, byCode } = useEligibilityTypes();
  const fileRef = useRef(null);
  const [pending, setPending] = useState([]); // files chosen before the first save
  const [current, setCurrent] = useState(record); // keeps the documents list fresh after uploads
  const [busyDoc, setBusyDoc] = useState(null);

  const form = useForm({ resolver: zodResolver(isEdit ? eligibilityUpdateSchema : eligibilityCreateSchema), defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    setPending([]);
    setCurrent(record);
    form.reset(record ? toValues(record) : { ...EMPTY, residentId: residentId ?? '', type: defaultType ?? '' });
  }, [open, record, residentId, defaultType, form]);

  const typeCode = useWatch({ control: form.control, name: 'type' });
  const issuedDate = useWatch({ control: form.control, name: 'issuedDate' });
  const type = byCode[typeCode];

  const choosable = types.filter((t) => isEdit || !existingTypes.includes(t.code));

  const suggestExpiry = () => {
    if (type?.validityYears && issuedDate) form.setValue('expiryDate', addYearsISO(issuedDate, type.validityYears), { shouldDirty: true });
  };

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['eligibilities'] }),
      queryClient.invalidateQueries({ queryKey: ['residents'] }),
      queryClient.invalidateQueries({ queryKey: ['stats'] }),
    ]);

  const save = useMutation({
    mutationFn: async (values) => {
      // Number fields come from inputs as strings; send real numbers.
      const details = { ...values.details };
      for (const f of type?.detailFields ?? []) {
        if (f.type === 'number' && details[f.key] !== '' && details[f.key] != null) details[f.key] = Number(details[f.key]);
      }
      const body = { ...values, details };
      if (isEdit) {
        delete body.residentId;
        delete body.type;
        return { saved: await eligibilitiesApi.update(record.id, body), failed: 0 };
      }
      const saved = await eligibilitiesApi.create(body);
      let failed = 0;
      let latest = saved;
      for (const file of pending) {
        try {
          latest = await eligibilitiesApi.uploadDocument(saved.id, file);
        } catch {
          failed += 1;
        }
      }
      return { saved: latest, failed };
    },
    onSuccess: async ({ saved, failed }) => {
      await refresh();
      toast.success(isEdit ? 'Record updated' : `${saved.typeLabel} record added`);
      if (failed) toast.warning(`${failed} document(s) could not be uploaded. Try again from the record.`);
      onSaved?.(saved);
      onOpenChange(false);
    },
    onError: (error) => {
      if (!applyServerErrors(error, form.setError)) toast.error(getErrorMessage(error));
    },
  });

  // ─── Documents (saved records upload immediately) ───────────────────
  const docs = current?.documents ?? [];
  const docCount = docs.length + pending.length;

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = checkFile(file);
    if (problem) return toast.error(problem);
    if (docCount >= MAX_ELIGIBILITY_DOCUMENTS) return toast.error(`Up to ${MAX_ELIGIBILITY_DOCUMENTS} documents per record.`);
    if (!isEdit) return setPending((p) => [...p, file]);
    setBusyDoc('upload');
    try {
      const updated = await eligibilitiesApi.uploadDocument(record.id, file);
      setCurrent(updated);
      await refresh();
      toast.success('Document uploaded');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Upload failed'));
    } finally {
      setBusyDoc(null);
    }
  };

  const removeDoc = async (doc) => {
    setBusyDoc(doc.id);
    try {
      const updated = await eligibilitiesApi.removeDocument(record.id, doc.id);
      setCurrent(updated);
      await refresh();
      toast.success('Document removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyDoc(null);
    }
  };

  const openDoc = async (doc) => {
    setBusyDoc(doc.id);
    try {
      await openFetchedFile(() => eligibilitiesApi.documentBlob(record.id, doc.id), { filename: `document.${doc.ext}` });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not open the document'));
    } finally {
      setBusyDoc(null);
    }
  };

  const c = form.control;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `${record.typeLabel} record` : 'New eligibility record'}</DialogTitle>
          <DialogDescription>
            {isEdit && record.residentName ? `${record.residentName} · ` : ''}
            ID details, validity and supporting documents for one sector.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            // The dialog can be opened from inside another form (resident profile); React events bubble
            // through portals, so keep this submit from also submitting the outer form.
            onSubmit={(e) => {
              e.stopPropagation();
              form.handleSubmit((v) => save.mutate(v))(e);
            }}
            className="grid gap-4 sm:grid-cols-2"
            noValidate
          >
            {!isEdit && !residentId && (
              <FormField
                control={c}
                name="residentId"
                render={({ field, fieldState }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Resident *</FormLabel>
                    <FormControl>
                      <ResidentCombobox value={field.value || null} onChange={(id) => field.onChange(id ?? '')} aria-invalid={!!fieldState.error} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {!isEdit && (
              <FormField
                control={c}
                name="type"
                render={({ field, fieldState }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Sector *</FormLabel>
                    <FormControl>
                      <OptionSelect
                        value={field.value}
                        onChange={(v) => {
                          field.onChange(v);
                          form.setValue('details', {});
                        }}
                        options={choosable.map((t) => t.code)}
                        labels={Object.fromEntries(choosable.map((t) => [t.code, t.label]))}
                        allowNone={false}
                        placeholder="Choose a sector"
                        aria-invalid={!!fieldState.error}
                      />
                    </FormControl>
                    {type?.autoRule && (
                      <FormDescription>
                        {type.label} is normally tagged automatically; add it here only to record an ID number or documents.
                      </FormDescription>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={c}
              name="idNumber"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>ID number</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. PWD-0128-2026-000123" autoComplete="off" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={c}
              name="issuedDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date issued</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={c}
              name="expiryDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="justify-between">
                    Expiry date
                    {type?.validityYears && issuedDate && (
                      <button type="button" onClick={suggestExpiry} className="text-primary flex items-center gap-1 text-xs font-normal hover:underline">
                        <Wand2 className="size-3" /> +{type.validityYears} yr{type.validityYears > 1 ? 's' : ''}
                      </button>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input type="date" min={issuedDate || undefined} {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormDescription>Past dates mark the record as expired.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {(type?.detailFields ?? []).map((f) => (
              <DetailField key={f.key} control={c} field={f} />
            ))}

            {isEdit && (
              <FormField
                control={c}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <FormControl>
                      <OptionSelect
                        value={field.value}
                        onChange={field.onChange}
                        options={['active', 'revoked']}
                        labels={{ active: 'Active (expired if past expiry)', revoked: 'Revoked / no longer eligible' }}
                        allowNone={false}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Supporting documents */}
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Supporting documents</p>
                <span className="text-muted-foreground text-xs">
                  {docCount}/{MAX_ELIGIBILITY_DOCUMENTS}
                </span>
              </div>
              {docs.length + pending.length > 0 && (
                <ul className="divide-y rounded-md border text-sm">
                  {docs.map((d, i) => (
                    <li key={d.id} className="flex items-center gap-2 px-3 py-2">
                      <FileText className="text-muted-foreground size-4" />
                      <span className="flex-1">
                        Document {i + 1} <span className="text-muted-foreground uppercase">· {d.ext}</span>
                      </span>
                      <Button type="button" variant="ghost" size="sm" disabled={busyDoc === d.id} onClick={() => openDoc(d)}>
                        {busyDoc === d.id ? <Loader2 className="animate-spin" /> : <ExternalLink />} Open
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="size-8" disabled={busyDoc === d.id} onClick={() => removeDoc(d)}>
                        <Trash2 />
                        <span className="sr-only">Remove document</span>
                      </Button>
                    </li>
                  ))}
                  {pending.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-2">
                      <FileText className="text-muted-foreground size-4" />
                      <span className="flex-1 truncate">{f.name}</span>
                      <span className="text-gold-foreground text-xs">Uploads on save</span>
                      <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setPending((p) => p.filter((_, j) => j !== i))}>
                        <Trash2 />
                        <span className="sr-only">Remove file</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={docCount >= MAX_ELIGIBILITY_DOCUMENTS || busyDoc === 'upload'}
                onClick={() => fileRef.current?.click()}
              >
                {busyDoc === 'upload' ? <Loader2 className="animate-spin" /> : <Paperclip />} Attach file
              </Button>
              <p className="text-muted-foreground text-xs">ID card scans, certificates or approval letters · JPG, PNG, WEBP or PDF · 5 MB each</p>
              <input ref={fileRef} type="file" className="hidden" accept={VALID_ID_MIME_TYPES.join(',')} onChange={onFile} />
            </div>

            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {isEdit ? 'Close' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" />}
                {isEdit ? 'Save changes' : 'Add record'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
