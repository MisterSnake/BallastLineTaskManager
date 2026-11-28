/**
 * Due dates are calendar days, written `YYYY-MM-DD`. They are converted with the local year, month and day, and
 * never through `toISOString()` or `new Date(string)`, which work in UTC and would shift the day.
 */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/** Local midnight of the day. */
export function fromIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day);
}

export function localToday(): string {
  return toIsoDate(new Date());
}
