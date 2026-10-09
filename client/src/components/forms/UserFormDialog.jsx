import { BARANGAY_ROLES, ROLE_LABELS, ROLE_VALUES, userCreateSchema, userUpdateSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { usersApi } from '@/api/endpoints';
import { BarangayCombobox } from '@/components/EntityCombobox';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const emptyValues = (defaults) => ({
  name: '',
  email: '',
  role: defaults.role ?? 'brgy_staff',
  barangayId: defaults.barangayId ?? null,
  status: 'active',
  password: '',
});

/**
 * Create / edit a user account.
 *  - super_admin: any role, any barangay
 *  - brgy_admin: barangay roles only, always their own barangay (server enforces this too)
 */
export function UserFormDialog({ open, onOpenChange, user, defaultBarangay }) {
  const { isSuperAdmin, user: me } = useAuth();
  const isEdit = Boolean(user);
  const fixedBarangayId = isSuperAdmin ? defaultBarangay?.id : me?.barangayId;

  const form = useForm({
    resolver: zodResolver(isEdit ? userUpdateSchema : userCreateSchema),
    defaultValues: emptyValues({ barangayId: fixedBarangayId }),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      user
        ? {
            name: user.name,
            email: user.email,
            role: user.role,
            barangayId: user.barangayId,
            status: user.status,
            password: '',
          }
        : emptyValues({ barangayId: fixedBarangayId })
    );
  }, [open, user, fixedBarangayId, form]);

  const role = form.watch('role');
  useEffect(() => {
    if (role === 'super_admin') form.setValue('barangayId', null, { shouldValidate: false });
  }, [role, form]);

  const roleOptions = isSuperAdmin ? ROLE_VALUES : BARANGAY_ROLES;
  const isSelf = user?.id === me?.id;

  const save = useSaveMutation({
    mutationFn: (values) => (isEdit ? usersApi.update(user.id, values) : usersApi.create(values)),
    invalidate: [['users'], ['barangays'], ['stats']],
    success: isEdit ? 'User updated' : 'User created',
    setError: form.setError,
    onSuccess: () => onOpenChange(false),
  });

  const onSubmit = (values) => {
    const body = { ...values };
    if (body.role === 'super_admin') body.barangayId = null;
    if (!isSuperAdmin) delete body.barangayId; // server pins it to the caller's barangay
    if (isEdit && !body.password) delete body.password;
    save.mutate(body);
  };

  const barangayLabel = user?.barangay?.name ?? (defaultBarangay?.id === form.getValues('barangayId') ? defaultBarangay?.name : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit user' : 'New user'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update account details, role, or access.' : 'Create an account and assign its role.'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input placeholder="Juan Dela Cruz" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="name@barangay.gov.ph" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={isSelf}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select role" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {roleOptions.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {isSelf && <FormDescription>You can’t change your own role.</FormDescription>}
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={isSelf}>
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

            {isSuperAdmin && role !== 'super_admin' && (
              <FormField
                control={form.control}
                name="barangayId"
                render={({ field, fieldState }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Barangay</FormLabel>
                    <FormControl>
                      <BarangayCombobox
                        value={field.value}
                        onChange={(id) => field.onChange(id)}
                        initialLabel={barangayLabel}
                        aria-invalid={!!fieldState.error}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>{isEdit ? 'New password' : 'Password'}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" {...field} />
                  </FormControl>
                  <FormDescription>
                    {isEdit ? 'Leave blank to keep the current password. ' : ''}At least 8 characters with a letter and a
                    number.
                  </FormDescription>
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
                {isEdit ? 'Save changes' : 'Create user'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
