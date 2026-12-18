// Trip dates are calendar dates (no timezone) — format in UTC so they never shift.
const fmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
export const formatDate = (iso: string) => fmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const formatRange = (a: string, b: string) =>
  a === b ? formatDate(a) : `${formatDate(a)} – ${formatDate(b)}`;
export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
