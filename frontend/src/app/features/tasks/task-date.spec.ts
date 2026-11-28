import { fromIsoDate, localToday, toIsoDate } from './task-date';

// Far from UTC on both sides, where converting through UTC would change the calendar day.
describe.each([
  ['Pacific/Auckland', -780],
  ['America/Los_Angeles', 480],
])('task dates in %s', (timeZone, januaryOffset) => {
  beforeEach(() => {
    vi.stubEnv('TZ', timeZone);
    // Guards against a runtime that ignores the variable, which would make these tests prove nothing.
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(januaryOffset);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  // Dates are built inside each test, after the time zone is in effect.
  it.each([
    ['2026-01-05', 0, 5, 0, 0],
    ['2026-12-31', 11, 31, 23, 59],
  ])('writes the local calendar day %s', (expected, month, day, hour, minute) => {
    expect(toIsoDate(new Date(2026, month, day, hour, minute))).toBe(expected);
  });

  it('reads a date as local midnight of that day', () => {
    const date = fromIsoDate('2026-03-09');

    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 9]);
    expect([date.getHours(), date.getMinutes()]).toEqual([0, 0]);
    expect(toIsoDate(date)).toBe('2026-03-09');
  });

  it.each([0, 23])('takes today from the local calendar at half past %i', (hour) => {
    vi.useFakeTimers({ now: new Date(2026, 10, 28, hour, 30) });

    expect(localToday()).toBe('2026-11-28');
  });
});
