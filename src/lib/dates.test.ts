import { describe, expect, it } from 'vitest';
import { isDueSoon, isOverdue, monthKey, monthsBack, daysBetween, toISODate } from './dates';

describe('dates', () => {
  it('monthKey returns yyyy-mm', () => {
    expect(monthKey(new Date('2026-12-23T10:00:00Z'))).toBe('2026-12');
  });

  it('toISODate converts and rejects junk', () => {
    expect(toISODate('2026-12-23T08:00:00Z')).toBe('2026-12-23');
    expect(toISODate('not-a-date')).toBeNull();
    expect(toISODate(null)).toBeNull();
  });

  it('daysBetween counts whole days', () => {
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
    expect(daysBetween('2026-12-08', '2026-12-01')).toBe(-7);
  });

  it('isOverdue flags past due dates only', () => {
    const today = new Date('2026-12-23T10:00:00Z');
    expect(isOverdue('2026-12-20', today)).toBe(true);
    expect(isOverdue('2026-12-23', today)).toBe(false); // same day is not overdue
    expect(isOverdue('2026-12-30', today)).toBe(false);
  });

  it('isDueSoon flags future dates within the window', () => {
    const today = new Date('2026-12-23T10:00:00Z');
    expect(isDueSoon('2026-12-25', 3, today)).toBe(true);
    expect(isDueSoon('2026-12-30', 3, today)).toBe(false);
    expect(isDueSoon('2026-12-20', 3, today)).toBe(false); // already overdue
    expect(isDueSoon(null, 3, today)).toBe(false);
  });

  it('monthsBack yields the last n months ending this month', () => {
    const out = monthsBack(3, new Date('2026-12-23T10:00:00Z'));
    expect(out).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});
