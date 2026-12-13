// Resample entire Monday-Sunday weeks, retaining paired predictions.
export function weeklyInterval(rows, forecast, baseline) {
  const weeks = new Map();
  for (const row of rows) {
    const week = Math.floor((Date.parse(row.date) / 86400000 + 3) / 7);
    const block = weeks.get(week) ?? { n: 0, sum: 0 };
    block.n++;
    block.sum += (forecast(row) - row.y) ** 2 - (baseline(row) - row.y) ** 2;
    weeks.set(week, block);
  }
  const blocks = [...weeks.values()];
  let seed = 42;
  const draws = Array.from({ length: 2000 }, () => {
    let n = 0,
      sum = 0;
    for (let i = 0; i < blocks.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const block = blocks[Math.floor((seed / 2 ** 32) * blocks.length)];
      n += block.n;
      sum += block.sum;
    }
    return sum / n;
  }).sort((a, b) => a - b);
  return [draws[49], draws[1949]];
}
