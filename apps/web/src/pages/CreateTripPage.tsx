import { zodResolver } from '@hookform/resolvers/zod';
import { createTripSchema, type CreateTripInput } from '@rendezvous/shared';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useCreateTrip } from '@/features/trips/api';
import { ApiError } from '@/lib/api';

const currencyNames = new Intl.DisplayNames(undefined, { type: 'currency' });
const currencies = Intl.supportedValuesOf('currency').map((c) => ({
  code: c,
  name: currencyNames.of(c) ?? c,
}));

export function CreateTripPage() {
  const navigate = useNavigate();
  const create = useCreateTrip();
  const { register, handleSubmit, setError, formState } = useForm<CreateTripInput>({
    resolver: zodResolver(createTripSchema),
    mode: 'onBlur',
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (v) => {
    try {
      const { trip } = await create.mutateAsync(v);
      navigate(`/trips/${trip.id}`, { state: { justCreated: true } });
    } catch (e) {
      if (e instanceof ApiError && Array.isArray(e.details))
        for (const d of e.details)
          setError(d.path as keyof CreateTripInput, { message: d.message });
      setError('root', { message: e instanceof ApiError ? e.message : 'Something went wrong' });
    }
  });

  return (
    <section className="mx-auto max-w-[520px]">
      <h1 className="mb-6">Create a trip</h1>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {errors.root && (
          <p role="alert" className="rounded-sm bg-bg-subtle px-3 py-2 text-[13px] text-danger">
            {errors.root.message}
          </p>
        )}
        <Field label="Trip name" error={errors.name?.message} {...register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Start date"
            type="date"
            error={errors.startDate?.message}
            {...register('startDate')}
          />
          <Field
            label="End date"
            type="date"
            error={errors.endDate?.message}
            {...register('endDate')}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="currency" className="text-[13px] font-medium">
            Currency
          </label>
          <select
            id="currency"
            defaultValue=""
            aria-invalid={!!errors.currency || undefined}
            aria-describedby="currency-msg"
            className="h-10 rounded-sm border border-border-strong bg-surface px-3"
            {...register('currency')}
          >
            <option value="" disabled>
              Choose the currency the group will spend in
            </option>
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
          <p
            id="currency-msg"
            className={`text-[13px] ${errors.currency ? 'text-danger' : 'text-text-muted'}`}
          >
            {errors.currency ? 'Choose a currency' : 'Budget and expenses use this currency.'}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="description" className="text-[13px] font-medium">
            Description <span className="font-normal text-text-muted">(optional)</span>
          </label>
          <textarea
            id="description"
            rows={3}
            className="rounded-sm border border-border-strong bg-surface px-3 py-2"
            {...register('description', { setValueAs: (v: string) => v.trim() || undefined })}
          />
        </div>
        <div className="mt-2 flex gap-3">
          <Button type="submit" loading={isSubmitting}>
            Create trip
          </Button>
          <Button asChild variant="ghost">
            <Link to="/trips">Cancel</Link>
          </Button>
        </div>
      </form>
    </section>
  );
}
