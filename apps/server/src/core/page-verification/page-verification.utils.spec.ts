import { addPeriod, computeStatus } from './page-verification.utils';

describe('page verification utils', () => {
  const now = new Date('2026-06-15T12:00:00Z');

  it('adds periods', () => {
    expect(addPeriod(now, 3, 'day')?.toISOString()).toBe(
      '2026-06-18T12:00:00.000Z',
    );
    expect(addPeriod(now, 2, 'week')?.toISOString()).toBe(
      '2026-06-29T12:00:00.000Z',
    );
    expect(addPeriod(now, 1, 'month')?.toISOString()).toBe(
      '2026-07-15T12:00:00.000Z',
    );
    expect(addPeriod(now, 1, 'year')?.toISOString()).toBe(
      '2027-06-15T12:00:00.000Z',
    );
    expect(addPeriod(now, null, 'day')).toBeNull();
    expect(addPeriod(now, 1, null)).toBeNull();
  });

  it('computes statuses', () => {
    const verifiedAt = new Date('2026-06-01T00:00:00Z');
    expect(
      computeStatus({ verifiedAt, expiresAt: null, invalidatedAt: null }, now),
    ).toBe('verified');
    expect(
      computeStatus(
        {
          verifiedAt,
          expiresAt: new Date('2026-08-01T00:00:00Z'),
          invalidatedAt: null,
        },
        now,
      ),
    ).toBe('verified');
    expect(
      computeStatus(
        {
          verifiedAt,
          expiresAt: new Date('2026-06-20T00:00:00Z'),
          invalidatedAt: null,
        },
        now,
      ),
    ).toBe('expiring');
    expect(
      computeStatus(
        {
          verifiedAt,
          expiresAt: new Date('2026-06-10T00:00:00Z'),
          invalidatedAt: null,
        },
        now,
      ),
    ).toBe('expired');
    expect(
      computeStatus({ verifiedAt, expiresAt: null, invalidatedAt: now }, now),
    ).toBe('invalidated');
    expect(
      computeStatus(
        { verifiedAt: null, expiresAt: null, invalidatedAt: null },
        now,
      ),
    ).toBe('invalidated');
  });
});

describe('expiring window', () => {
  it('is a quarter of short periods and at most a week', () => {
    const verifiedAt = new Date('2026-06-01T00:00:00Z');
    const weekly = new Date('2026-06-08T00:00:00Z');
    // 3 days before a weekly expiry: still verified (window is 1.75 days)
    expect(
      computeStatus(
        { verifiedAt, expiresAt: weekly, invalidatedAt: null },
        new Date('2026-06-05T00:00:00Z'),
      ),
    ).toBe('verified');
    expect(
      computeStatus(
        { verifiedAt, expiresAt: weekly, invalidatedAt: null },
        new Date('2026-06-07T00:00:00Z'),
      ),
    ).toBe('expiring');
  });
});
