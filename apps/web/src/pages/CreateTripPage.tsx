import { zodResolver } from '@hookform/resolvers/zod';
import {
  addDays,
  checkTripDates,
  createTripSchema,
  MAX_PLANNING_HORIZON_DAYS,
  planningToday,
  type CreateTripInput,
} from '@rendezvous/shared';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Stagger } from '@/components/motion';
import { useRecommendations } from '@/features/recommendations/api';
import { PlaceCard } from '@/features/recommendations/PlaceCard';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { DateTips } from '@/features/insights/DateTips';
import { useCreateTrip } from '@/features/trips/api';
import { ApiError } from '@/lib/api';

const currencyNames = new Intl.DisplayNames(undefined, { type: 'currency' });
const currencies = Intl.supportedValuesOf('currency').map((c) => ({
  code: c,
  name: currencyNames.of(c) ?? c,
}));

// D-027: the server enforces the same rules; mirroring them here gives instant feedback.
const strictSchema = createTripSchema.superRefine((v, ctx) => {
  for (const i of checkTripDates(v, planningToday()))
    ctx.addIssue({ code: 'custom', path: [i.path], message: i.message });
});

export function CreateTripPage() {
  const today = planningToday();
  const navigate = useNavigate();
  const [params] = useSearchParams(); // prefilled from Explore → “Plan a trip here”
  const create = useCreateTrip();
  const { register, handleSubmit, setError, formState, control } = useForm<CreateTripInput>({
    resolver: zodResolver(strictSchema),
    defaultValues: {
      name: params.get('name') ?? '',
      startDate: params.get('start') ?? '',
      endDate: params.get('end') ?? '',
      currency: params.get('start') ? 'INR' : undefined,
    },
    mode: 'onChange',
  });
  const [startDate, endDate] = useWatch({ control, name: ['startDate', 'endDate'] });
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
    <div className="mx-auto max-w-[980px]">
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
              min={today}
              max={addDays(today, MAX_PLANNING_HORIZON_DAYS)}
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Field
              label="End date"
              type="date"
              min={startDate ? addDays(startDate, 1) : addDays(today, 1)}
              error={errors.endDate?.message}
              {...register('endDate')}
            />
          </div>
          <DateTips
            startDate={startDate}
            endDate={errors.startDate || errors.endDate ? undefined : endDate}
          />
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
      <IdeasForDates
        startDate={startDate}
        endDate={errors.startDate || errors.endDate ? undefined : endDate}
      />
    </div>
  );
}

/** Top ideas for the chosen dates (D-029), shown under the form. */
export function IdeasForDates({ startDate, endDate }: { startDate?: string; endDate?: string }) {
  const recs = useRecommendations({ startDate, endDate, vibes: [], limit: 3 });
  if (!recs.data?.places.length) return null;
  return (
    <section aria-label="Ideas for these dates" className="mt-10">
      <div className="mb-3 flex items-end justify-between">
        <h2 className="font-serif text-[22px]">Ideas for these dates</h2>
        <Link
          to={`/explore?start=${startDate}&end=${endDate}`}
          className="text-[14px] font-medium text-primary hover:underline"
        >
          Explore all →
        </Link>
      </div>
      <Stagger className="grid gap-3 sm:grid-cols-3">
        {recs.data.places.map((p) => (
          <PlaceCard
            key={p.id}
            place={p}
            size="compact"
            month={startDate ? Number(startDate.slice(5, 7)) - 1 : undefined}
          />
        ))}
      </Stagger>
    </section>
  );
}
