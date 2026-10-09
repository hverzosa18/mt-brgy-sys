import { CERTIFICATE_LABELS, CERTIFICATE_PURPOSES, CERTIFICATE_TYPES, CERTIFICATE_VALIDITY_DAYS, certificateIssueSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Loader2, TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { applyServerErrors, getErrorMessage } from '@/api/client';
import { certificatesApi } from '@/api/endpoints';
import { ResidentCombobox } from '@/components/EntityCombobox';
import { OptionSelect } from '@/components/OptionSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { blobErrorMessage, openFetchedFile } from '@/lib/utils';

const EMPTY = { residentId: '', type: 'barangay_clearance', purpose: '', orNumber: '', amount: '' };

/** Opens a certificate PDF in a new tab — call straight from a click handler (see openFetchedFile). */
export async function openCertificatePdf(id, { win, controlNo } = {}) {
  try {
    await openFetchedFile(() => certificatesApi.pdfBlob(id), { win, filename: `${controlNo ?? 'certificate'}.pdf` });
  } catch (err) {
    toast.error(await blobErrorMessage(err, 'Could not open the certificate'));
  }
}

/**
 * Issue a Barangay Clearance / Certificate of Residency / Certificate of Indigency.
 * Saves a register entry with a control number, then opens the printable PDF.
 */
export function IssueCertificateDialog({ open, onOpenChange, residentId, residentName, missingSignatory }) {
  const queryClient = useQueryClient();
  const form = useForm({ resolver: zodResolver(certificateIssueSchema), defaultValues: EMPTY });

  useEffect(() => {
    if (open) form.reset({ ...EMPTY, residentId: residentId ?? '' });
  }, [open, residentId, form]);

  const type = form.watch('type');

  const issue = useMutation({
    mutationFn: ({ values }) => certificatesApi.issue(values),
    onSuccess: async (cert, { win }) => {
      await queryClient.invalidateQueries({ queryKey: ['certificates'] });
      toast.success(`${cert.typeLabel} ${cert.controlNo} issued`);
      onOpenChange(false);
      openCertificatePdf(cert.id, { win, controlNo: cert.controlNo });
    },
    onError: (error, { win }) => {
      win?.close();
      if (!applyServerErrors(error, form.setError)) toast.error(getErrorMessage(error));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Issue certificate</DialogTitle>
          <DialogDescription>
            {residentName ? `For ${residentName}. ` : ''}A control number is assigned and the printable PDF opens in a new tab.
          </DialogDescription>
        </DialogHeader>

        {missingSignatory && (
          <div className="border-gold/50 bg-gold/10 flex gap-2 rounded-md border px-3 py-2.5 text-sm">
            <TriangleAlert className="text-gold-foreground mt-0.5 size-4 shrink-0" />
            <span>
              The Punong Barangay’s name isn’t set, so the signature line will be blank. A barangay admin can add it from the
              dashboard’s <strong>Barangay profile</strong> card.
            </span>
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={(e) => {
              e.stopPropagation();
              // Open the PDF tab now, while this is still a user click (popup blockers).
              const win = window.open('', '_blank');
              form.handleSubmit(
                (values) => issue.mutate({ values, win }),
                () => win?.close()
              )(e);
            }}
            className="grid gap-4 sm:grid-cols-2"
            noValidate
          >
            {!residentId && (
              <FormField
                control={form.control}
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
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Certificate *</FormLabel>
                  <FormControl>
                    <OptionSelect value={field.value} onChange={field.onChange} options={CERTIFICATE_TYPES} labels={CERTIFICATE_LABELS} allowNone={false} />
                  </FormControl>
                  <FormDescription>Valid for {CERTIFICATE_VALIDITY_DAYS[type]} days from issue.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Purpose *</FormLabel>
                  <FormControl>
                    <Input list="certificate-purposes" placeholder="e.g. Employment" autoComplete="off" {...field} />
                  </FormControl>
                  <datalist id="certificate-purposes">
                    {CERTIFICATE_PURPOSES.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="orNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>O.R. number</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fee (₱)</FormLabel>
                  <FormControl>
                    <Input type="number" min={0} step="0.01" inputMode="decimal" placeholder="Free" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={issue.isPending}>
                {issue.isPending ? <Loader2 className="animate-spin" /> : <FileText />} Issue &amp; print
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
