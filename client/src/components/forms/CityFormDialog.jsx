import { cityCreateSchema, cityUpdateSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { citiesApi } from '@/api/endpoints';
import { ProvinceCombobox } from '@/components/EntityCombobox';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const empty = { provinceId: '', name: '', code: '', type: 'municipality' };

export function CityFormDialog({ open, onOpenChange, city }) {
  const isEdit = Boolean(city);
  const form = useForm({ resolver: zodResolver(isEdit ? cityUpdateSchema : cityCreateSchema), defaultValues: empty });

  useEffect(() => {
    if (open)
      form.reset(city ? { provinceId: city.provinceId, name: city.name, code: city.code, type: city.type } : empty);
  }, [open, city, form]);

  const save = useSaveMutation({
    mutationFn: (values) => (isEdit ? citiesApi.update(city.id, values) : citiesApi.create(values)),
    invalidate: [['cities'], ['provinces'], ['stats']],
    success: isEdit ? 'City / municipality updated' : 'City / municipality created',
    setError: form.setError,
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit city / municipality' : 'New city / municipality'}</DialogTitle>
          <DialogDescription>Cities and municipalities sit under a province.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
            <FormField
              control={form.control}
              name="provinceId"
              render={({ field, fieldState }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Province</FormLabel>
                  <FormControl>
                    <ProvinceCombobox
                      value={field.value}
                      onChange={(id) => field.onChange(id ?? '')}
                      initialLabel={city?.province?.name}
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
                <FormItem className="sm:col-span-2">
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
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
                    <Input inputMode="numeric" className="font-mono" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="city">City</SelectItem>
                      <SelectItem value="municipality">Municipality</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" />}
                {isEdit ? 'Save changes' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
