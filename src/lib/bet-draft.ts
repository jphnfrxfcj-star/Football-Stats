import { matchKey, type BetLeg } from '../domain/bets';

/** A leg that is not saved yet; the price can be typed later. */
export type DraftLeg = Omit<BetLeg, 'odd'> & { odd: number | null };
const key = 'matchday:bet-draft';

/** Legs that have not started; everything else can no longer be noted. */
export function readDraft(now = Date.now()): DraftLeg[] {
  try {
    const legs = JSON.parse(localStorage.getItem(key) ?? '[]') as DraftLeg[];
    return Array.isArray(legs) ? legs.filter((l) => Date.parse(l.kickoff) > now) : [];
  } catch {
    return [];
  }
}
export function writeDraft(legs: DraftLeg[]) {
  try {
    localStorage.setItem(key, JSON.stringify(legs));
  } catch {
    // Without storage the draft lives only on the page itself.
  }
}
/** One leg per match: a second market of the same match replaces the first. */
export const addToDraft = (leg: DraftLeg) =>
  writeDraft([...readDraft().filter((l) => matchKey(l) !== matchKey(leg)), leg]);
