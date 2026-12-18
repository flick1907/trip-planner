import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from '@rendezvous/shared';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm, type FieldValues, type Path, type UseFormSetError } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

function AuthLayout({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-[400px] px-4 py-16">
      <Link to="/" className="font-serif text-[18px] font-semibold">
        Rendezvous
      </Link>
      <h1 className="mt-8 mb-6">{title}</h1>
      {children}
      <p className="mt-6 text-[13px] text-text-muted">{footer}</p>
    </main>
  );
}

function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="self-start text-[13px] text-text-muted inline-flex items-center gap-1 min-h-11 md:min-h-0"
      aria-pressed={shown}
    >
      {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      {shown ? 'Hide password' : 'Show password'}
    </button>
  );
}

/** Maps server errors onto the form, keeping the user's input. */
function applyServerError<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>) {
  const e = err instanceof ApiError ? err : null;
  if (e && Array.isArray(e.details))
    for (const d of e.details) setError(d.path as Path<T>, { message: d.message });
  setError('root' as Path<T>, {
    message:
      e?.status === 429
        ? 'Too many attempts. Try again in a few minutes.'
        : (e?.message ?? 'Something went wrong'),
  });
}

function useRedirectBack() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  return () => navigate(from ?? '/trips', { replace: true });
}

const RootError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="rounded-sm bg-bg-subtle px-3 py-2 text-[13px] text-danger">
      {message}
    </p>
  ) : null;

export function LoginPage() {
  const { login } = useAuth();
  const done = useRedirectBack();
  const [shown, setShown] = useState(false);
  const { register, handleSubmit, setError, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
  });
  const { errors, isSubmitting } = formState;

  return (
    <AuthLayout
      title="Log in"
      footer={
        <>
          New here?{' '}
          <Link className="text-primary underline" to="/signup">
            Create an account
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((v) => login(v).then(done, (e) => applyServerError(e, setError)))}
      >
        <RootError message={errors.root?.message} />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label="Password"
          type={shown ? 'text' : 'password'}
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordToggle shown={shown} onToggle={() => setShown((s) => !s)} />
        <Button type="submit" loading={isSubmitting}>
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const { register: signUp } = useAuth();
  const done = useRedirectBack();
  const [shown, setShown] = useState(false);
  const { register, handleSubmit, setError, formState } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onBlur',
  });
  const { errors, isSubmitting } = formState;

  return (
    <AuthLayout
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link className="text-primary underline" to="/login">
            Log in
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((v) => signUp(v).then(done, (e) => applyServerError(e, setError)))}
      >
        <RootError message={errors.root?.message} />
        <Field
          label="Your name"
          autoComplete="name"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label="Password"
          type={shown ? 'text' : 'password'}
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordToggle shown={shown} onToggle={() => setShown((s) => !s)} />
        <Button type="submit" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
