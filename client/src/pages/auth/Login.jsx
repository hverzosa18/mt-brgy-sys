import { loginSchema } from '@brgy/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { getErrorMessage } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { homePathFor, useAuth } from '@/context/AuthContext';
import { BrandMark } from '@/layouts/AppShell';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState(null);

  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    setError(null);
    try {
      const user = await login(values);
      const from = location.state?.from?.pathname;
      navigate(from && from !== '/' ? from : homePathFor(user), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in'));
      form.setValue('password', '');
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div className="bg-sidebar text-sidebar-foreground relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />
        <div className="relative flex items-center gap-3">
          <BrandMark className="size-10" />
          <span className="text-sm font-semibold tracking-[0.16em] uppercase opacity-80">Barangay IS</span>
        </div>
        <div className="relative max-w-md space-y-5">
          <div className="bg-gold h-1 w-16 rounded-full" />
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-white">
            Barangay Information System
          </h1>
          <p className="text-sidebar-foreground/75 text-base leading-relaxed">
            One platform for every barangay — residents, households, and sector eligibility, each kept in its own
            secure scope.
          </p>
        </div>
        <p className="text-sidebar-foreground/50 relative text-xs">Province → City / Municipality → Barangay</p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <BrandMark className="size-10 lg:hidden" />
            <h2 className="text-2xl font-bold tracking-tight">Sign in</h2>
            <p className="text-muted-foreground text-sm">Use the account issued by your barangay or platform administrator.</p>
          </div>

          {error && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="username" autoFocus placeholder="you@barangay.gov.ph" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="current-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="h-10 w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
                Sign in
              </Button>
            </form>
          </Form>
          <p className="text-muted-foreground text-xs">
            Forgot your password? Ask your barangay administrator to reset it.
          </p>
        </div>
      </div>
    </div>
  );
}
