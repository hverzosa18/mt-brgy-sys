import {
  DWELLING_LABELS,
  DWELLING_TYPES,
  ELECTRICITY_LABELS,
  ELECTRICITY_SOURCES,
  householdCreateSchema,
  householdUpdateSchema,
  INCOME_BRACKETS,
  INCOME_LABELS,
  WATER_LABELS,
  WATER_SOURCES,
} from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { householdsApi } from '@/api/endpoints';
import { ResidentCombobox } from '@/components/EntityCombobox';
import { OptionSelect } from '@/components/OptionSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const EMPTY = {
  householdNo: '',
  purok: '',
  street: '',
  landmark: '',
  dwellingType: '',
  waterSource: '',
  electricitySource: '',
  monthlyIncomeRange: '',
  headId: '',
};

const toValues = (h) => ({
  householdNo: h.householdNo ?? '',
  purok: h.purok ?? '',
  street: h.street ?? '',
  landmark: h.landmark ?? '',
  dwellingType: h.dwellingType ?? '',
  waterSource: h.waterSource ?? '',
  electricitySource: h.electricitySource ?? '',
  monthlyIncomeRange: h.monthlyIncomeRange ?? '',
});

function SelectField({ form, name, label, options, labels }) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <OptionSelect value={field.value} onChange={field.onChange} options={options} labels={labels} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({ form, name, label, className, list, ...props }) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input list={list} {...props} {...field} value={field.value ?? ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function HouseholdFormDialog({ open, onOpenChange, household, onSaved }) {
  const isEdit = Boolean(household);
  const form = useForm({ resolver: zodResolver(isEdit ? householdUpdateSchema : householdCreateSchema), defaultValues: EMPTY });

  const { data: nextNo } = useQuery({
    queryKey: ['households', 'next-number'],
    queryFn: householdsApi.nextNumber,
    enabled: open && !isEdit,
    staleTime: 0,
  });
  const { data: puroks = [] } = useQuery({ queryKey: ['households', 'puroks'], queryFn: householdsApi.puroks, enabled: open });

  useEffect(() => {
    if (!open) return;
    form.reset(isEdit ? toValues(household) : EMPTY);
  }, [open, household, isEdit, form]);

  // Pre-fill the suggested number once it arrives (only if the user hasn't typed one).
  useEffect(() => {
    if (open && !isEdit && nextNo && !form.getValues('householdNo')) form.setValue('householdNo', nextNo);
  }, [open, isEdit, nextNo, form]);

  const save = useSaveMutation({
    mutationFn: (values) => (isEdit ? householdsApi.update(household.id, values) : householdsApi.create(values)),
    invalidate: [['households'], ['residents'], ['stats']],
    success: isEdit ? 'Household updated' : (h) => `Household ${h.householdNo} created`,
    setError: form.setError,
    onSuccess: (h) => {
      onOpenChange(false);
      onSaved?.(h);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit household ${household.householdNo}` : 'New household'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update the address and dwelling information.' : 'Record the dwelling first, then add its members.'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
            <TextField form={form} name="householdNo" label="Household no. *" autoComplete="off" />
            <TextField form={form} name="purok" label="Purok / sitio" list="purok-options" autoComplete="off" />
            <datalist id="purok-options">
              {puroks.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <TextField form={form} name="street" label="Street / house no." />
            <TextField form={form} name="landmark" label="Landmark" placeholder="Near the chapel" />

            <SelectField form={form} name="dwellingType" label="Dwelling type" options={DWELLING_TYPES} labels={DWELLING_LABELS} />
            <SelectField form={form} name="monthlyIncomeRange" label="Household monthly income" options={INCOME_BRACKETS} labels={INCOME_LABELS} />
            <SelectField form={form} name="waterSource" label="Water source" options={WATER_SOURCES} labels={WATER_LABELS} />
            <SelectField form={form} name="electricitySource" label="Electricity" options={ELECTRICITY_SOURCES} labels={ELECTRICITY_LABELS} />

            {!isEdit && (
              <FormField
                control={form.control}
                name="headId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Household head</FormLabel>
                    <FormControl>
                      <ResidentCombobox unassignedOnly clearable value={field.value || null} onChange={(id) => field.onChange(id ?? '')} />
                    </FormControl>
                    <FormDescription>
                      Optional — shows residents not yet in a household. You can add or change the head later.
                    </FormDescription>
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
                {isEdit ? 'Save changes' : 'Create household'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
