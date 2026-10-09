import { barangayCreateSchema, barangayUpdateSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { barangaysApi } from '@/api/endpoints';
import { CityCombobox } from '@/components/EntityCombobox';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const empty = { cityId: '', name: '', code: '', address: '', contact: '', punongBarangay: '', secretary: '', status: 'active' };

/**
 * @param limited  barangay-admin mode: only address and contact are editable.
 */
export function BarangayFormDialog({ open, onOpenChange, barangay, limited = false }) {
  const isEdit = Boolean(barangay);
  const form = useForm({
    resolver: zodResolver(isEdit ? barangayUpdateSchema : barangayCreateSchema),
    defaultValues: empty,
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      barangay
        ? {
            cityId: barangay.cityId,
            name: barangay.name,
            code: barangay.code,
            address: barangay.address ?? '',
            contact: barangay.contact ?? '',
            punongBarangay: barangay.punongBarangay ?? '',
            secretary: barangay.secretary ?? '',
            status: barangay.status,
          }
        : empty
    );
  }, [open, barangay, form]);

  const save = useSaveMutation({
    mutationFn: (values) => (isEdit ? barangaysApi.update(barangay.id, values) : barangaysApi.create(values)),
    invalidate: [['barangays'], ['stats']],
    success: isEdit ? 'Barangay updated' : 'Barangay created',
    setError: form.setError,
    onSuccess: () => onOpenChange(false),
  });

  const onSubmit = (values) => {
    const body = limited
      ? { address: values.address, contact: values.contact, punongBarangay: values.punongBarangay, secretary: values.secretary }
      : values;
    save.mutate(body);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? (limited ? 'Edit barangay profile' : 'Edit barangay') : 'New barangay'}</DialogTitle>
          <DialogDescription>
            {limited
              ? 'Office details and the officials printed on certificates.'
              : 'Barangays are normally imported from PSGC. Add one manually only if it is missing.'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
            {!limited && (
              <>
                <FormField
                  control={form.control}
                  name="cityId"
                  render={({ field, fieldState }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>City / Municipality</FormLabel>
                      <FormControl>
                        <CityCombobox
                          value={field.value}
                          onChange={(id) => field.onChange(id ?? '')}
                          initialLabel={barangay?.city?.name}
                          aria-invalid={!!fieldState.error}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Barangay name</FormLabel>
                      <FormControl>
                        <Input placeholder="San Isidro" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>PSGC code</FormLabel>
                      <FormControl>
                        <Input placeholder="012801001" inputMode="numeric" className="font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Office address</FormLabel>
                  <FormControl>
                    <Input placeholder="Barangay Hall, Rizal St." {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contact"
              render={({ field }) => (
                <FormItem className={limited ? 'sm:col-span-2' : undefined}>
                  <FormLabel>Contact number</FormLabel>
                  <FormControl>
                    <Input placeholder="0917 123 4567" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="punongBarangay"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Punong Barangay</FormLabel>
                  <FormControl>
                    <Input placeholder="Hon. Juan Dela Cruz" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="secretary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Barangay Secretary</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional" {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!limited && (
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" />}
                {isEdit ? 'Save changes' : 'Create barangay'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
