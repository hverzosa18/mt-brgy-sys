import { provinceCreateSchema, provinceUpdateSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { provincesApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const empty = { name: '', code: '', region: '' };

export function ProvinceFormDialog({ open, onOpenChange, province }) {
  const isEdit = Boolean(province);
  const form = useForm({ resolver: zodResolver(isEdit ? provinceUpdateSchema : provinceCreateSchema), defaultValues: empty });
  const { data: regions = [] } = useQuery({ queryKey: ['provinces', 'regions'], queryFn: provincesApi.regions, enabled: open });

  useEffect(() => {
    if (open) form.reset(province ? { name: province.name, code: province.code, region: province.region } : empty);
  }, [open, province, form]);

  const save = useSaveMutation({
    mutationFn: (values) => (isEdit ? provincesApi.update(province.id, values) : provincesApi.create(values)),
    invalidate: [['provinces'], ['stats']],
    success: isEdit ? 'Province updated' : 'Province created',
    setError: form.setError,
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit province' : 'New province'}</DialogTitle>
          <DialogDescription>Use the official PSGC code so records stay aligned with PSA data.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Province name</FormLabel>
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
                    <Input inputMode="numeric" className="font-mono" placeholder="012800000" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="region"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Region</FormLabel>
                  <FormControl>
                    <Input list="region-options" placeholder="Region I (Ilocos Region)" {...field} />
                  </FormControl>
                  <datalist id="region-options">
                    {regions.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" />}
                {isEdit ? 'Save changes' : 'Create province'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
