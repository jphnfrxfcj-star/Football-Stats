import { describe, expect, it } from 'vitest';
import { fillKickoffs } from '../server/providers/football-data-org';
import { normalizeSchedule } from '../server/providers/free-football';
import type { Fixture } from '../src/domain/models';

const doc = (matches: unknown[]) => ({
  text: JSON.stringify({ matches }),
  fetchedAt: '2026-12-13T10:00:00Z',
});
const [placeholder] = normalizeSchedule(
  doc([{ date: '2026-12-20', team1: 'Arsenal FC', team2: 'Fulham FC' }]),
  2026,
  'open',
);
const org = (patch: Partial<Fixture> = {}): Fixture => ({
  ...placeholder,
  refs: [{ provider: 'football-data-org', externalId: '42' }],
  kickoff: '2026-12-19T17:30:00Z',
  kickoffKnown: true,
  sourceDate: '2026-12-19',
  provenance: {
    sources: [{ name: 'football-data-org', url: 'org', fetchedAt: '2026-12-13T10:00:00Z' }],
    fields: { kickoff: 'football-data-org' },
    conflicts: [],
  },
  ...patch,
});

describe('fillKickoffs', () => {
  it('completes an unknown kickoff and its real date from a confirmed second source', () => {
    expect(placeholder.kickoffKnown).toBe(false);
    const [filled] = fillKickoffs([placeholder], [org()]);
    expect(filled.kickoffKnown).toBe(true);
    expect(filled.kickoff).toBe('2026-12-19T17:30:00Z');
    expect(filled.sourceDate).toBe('2026-12-19');
    expect(filled.provenance?.fields.kickoff).toBe('football-data-org');
    expect(filled.provenance?.conflicts).toHaveLength(1);
    expect(filled.refs.map((r) => r.provider)).toContain('football-data-org');
  });
  it('ignores provisional, finished or unrelated second-source rows', () => {
    for (const other of [
      org({ kickoffKnown: false }),
      org({ status: 'finished' }),
      org({ id: 'free-fixture-other' }),
    ])
      expect(fillKickoffs([placeholder], [other])[0]).toBe(placeholder);
  });
  it('never replaces a kickoff that is already known', () => {
    const known = { ...placeholder, kickoffKnown: true, kickoff: '2026-12-20T14:00:00Z' };
    expect(fillKickoffs([known], [org()])[0]).toBe(known);
  });
});
