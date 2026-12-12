import { describe, expect, it } from 'vitest';
import {
  getDaysRemaining,
  getMilestoneForDays,
  getStatus,
  shouldNotify,
} from '../../src/services/statusEngine.js';

describe('statusEngine', () => {
  const now = new Date('2026-06-01T23:59:59.000Z');

  it('truncates to UTC start of day when computing days remaining', () => {
    const nextDay = new Date('2026-06-02T00:00:01.000Z');
    expect(getDaysRemaining(nextDay, now)).toBe(1);

    const sameDayEarlier = new Date('2026-06-01T00:01:00.000Z');
    expect(getDaysRemaining(sameDayEarlier, now)).toBe(0);
  });

  it('returns Unknown when expiresAt is null or invalid', () => {
    expect(getStatus(null, 'medium', now)).toBe('Unknown');
    expect(getStatus(undefined, 'high', now)).toBe('Unknown');
    expect(getStatus('not-a-date', 'low', now)).toBe('Unknown');
  });

  it('maps boundary dates accurately for low/medium criticality (30/7/0)', () => {
    expect(getStatus(new Date('2026-05-31T12:00:00Z'), 'medium', now)).toBe('Expired');
    expect(getStatus(new Date('2026-06-01T12:00:00Z'), 'medium', now)).toBe('Expired');
    expect(getStatus(new Date('2026-06-02T12:00:00Z'), 'medium', now)).toBe('Critical');
    expect(getStatus(new Date('2026-06-08T12:00:00Z'), 'medium', now)).toBe('Critical'); // +7d
    expect(getStatus(new Date('2026-06-09T12:00:00Z'), 'medium', now)).toBe('Expiring soon'); // +8d
    expect(getStatus(new Date('2026-07-01T12:00:00Z'), 'medium', now)).toBe('Expiring soon'); // +30d
    expect(getStatus(new Date('2026-07-02T12:00:00Z'), 'low', now)).toBe('OK'); // +31d
  });

  it('warns earlier for high criticality (45/14/0)', () => {
    expect(getStatus(new Date('2026-06-01T12:00:00Z'), 'high', now)).toBe('Expired'); // 0d
    expect(getStatus(new Date('2026-06-15T12:00:00Z'), 'high', now)).toBe('Critical'); // +14d
    expect(getStatus(new Date('2026-06-16T12:00:00Z'), 'high', now)).toBe('Expiring soon'); // +15d
    expect(getStatus(new Date('2026-07-16T12:00:00Z'), 'high', now)).toBe('Expiring soon'); // +45d
    expect(getStatus(new Date('2026-07-17T12:00:00Z'), 'high', now)).toBe('OK'); // +46d
  });

  it('computes notification milestones and prevents duplicate alerts', () => {
    expect(getMilestoneForDays(35)).toBeNull();
    expect(getMilestoneForDays(30)).toBe(30);
    expect(getMilestoneForDays(29)).toBe(30);
    expect(getMilestoneForDays(14)).toBe(14);
    expect(getMilestoneForDays(7)).toBe(7);
    expect(getMilestoneForDays(3)).toBe(3);
    expect(getMilestoneForDays(1)).toBe(1);
    expect(getMilestoneForDays(0)).toBe(0);
    expect(getMilestoneForDays(-5)).toBe(0);

    const item = {
      expiresAt: new Date('2026-06-15T00:00:00Z'),
      status: 'Expiring soon',
      lastNotifiedMilestone: null,
    };
    expect(shouldNotify(item, 30)).toBe(true);

    item.lastNotifiedMilestone = 30;
    expect(shouldNotify(item, 30)).toBe(false);
    expect(shouldNotify(item, 14)).toBe(true);

    item.lastNotifiedMilestone = 0;
    expect(shouldNotify(item, 0)).toBe(false);

    expect(shouldNotify({ expiresAt: null, status: 'Unknown' }, 7)).toBe(false);
    expect(shouldNotify(item, null)).toBe(false);
  });
});
