import { describe, expect, it } from 'vitest';
import { footballDataTtl, isFootballDataUrl } from '../server/providers/free-football';

const at = (iso: string) => footballDataTtl(Date.parse(iso));

describe('Football-Data.co.uk download policy', () => {
  it('waits until the next Tuesday or Friday slot', () => {
    // Sunday 13 Dec 2026 15:00 UTC → Tuesday 15 Dec 14:00 UTC
    expect(at('2026-12-13T15:00:00Z')).toBe(47 * 3600);
    // Tuesday after the slot → Friday 18:00 UTC
    expect(at('2026-12-15T14:00:01Z')).toBe(3 * 86400 + 4 * 3600 - 1);
    // Friday after the slot → next Tuesday 14:00 UTC
    expect(at('2026-12-18T18:30:00Z')).toBe(3 * 86400 + 19.5 * 3600);
  });
  it('allows at most two refreshes in any week', () => {
    let now = Date.parse('2026-12-13T00:00:00Z');
    const end = now + 7 * 86400000;
    let refreshes = 0;
    while (now < end) {
      now += footballDataTtl(now) * 1000;
      if (now < end) refreshes++;
    }
    expect(refreshes).toBeLessThanOrEqual(2);
  });
  it('recognises only Football-Data.co.uk URLs', () => {
    expect(isFootballDataUrl('https://www.football-data.co.uk/fixtures.csv')).toBe(true);
    expect(isFootballDataUrl('https://api.football-data.org/v4/matches')).toBe(false);
  });
});
