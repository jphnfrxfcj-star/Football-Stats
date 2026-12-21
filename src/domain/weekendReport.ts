export type Weekend = {
  friday: string;
  missed: boolean;
  W17: (number | null)[];
  W10: (number | null)[];
};

// Chronological, one virtual unit per ticket. Close a portfolio weekend as a whole.
export function weekendStats(rows: Weekend[], strategy: 'W17' | 'W10', limit: 1 | 2) {
  let bets = 0,
    wins = 0,
    played = 0,
    skipped = 0,
    pending = 0;
  let net = 0,
    high = 0,
    drawdown = 0;
  for (const row of rows) {
    if (row.missed) continue;
    const tickets = row[strategy].slice(0, limit);
    if (!tickets.length) {
      skipped++;
      continue;
    }
    if (tickets.includes(null)) {
      pending++;
      continue;
    }
    played++;
    bets += tickets.length;
    wins += tickets.filter((value) => value! > 0).length;
    net += tickets.reduce<number>((sum, value) => sum + value!, 0);
    high = Math.max(high, net);
    drawdown = Math.max(drawdown, high - net);
  }
  return { bets, wins, played, skipped, pending, net, drawdown };
}
