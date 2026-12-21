"""Cross-ticket fixture caps for the calibrated mixed replay."""

import json
import sys
from collections import Counter
from itertools import permutations
from pathlib import Path

import numpy as np

from evaluate import week
from mixed import BANDS, labels, run

ORDER = tuple(range(len(BANDS)))
CAPS = (3, 2, 1)


def choose(bands, cap, order=ORDER):
    used = Counter()
    picks = []
    for band in order:
        for ticket in bands[band]:
            if all(used[f] < cap for f in ticket["fixtures"]):
                picks.append(ticket)
                used.update(ticket["fixtures"])
                break
    return picks


def replay(folder, prices):
    days = []

    def on_day(day, year):
        options = [{} for _ in BANDS]
        days.append((day, year, options))

        def collect(band, rank, odd, legs):
            fixtures = tuple(i[:3] for i in rank[2])
            old = options[band].get(fixtures)
            if old is None or rank < old["rank"]:
                failed = [i for i, (g, m) in zip(rank[2], legs) if not labels(g)[m]]
                options[band][fixtures] = dict(
                    rank=rank, fixtures=fixtures, failed=failed, odd=odd
                )

        return collect

    result = run(folder, prices, on_day)
    reference = Path(__file__).resolve().parents[2] / "docs/combi2/mixed.json"
    if result["bands"] != json.loads(reference.read_text())["bands"]:
        raise ValueError("Mixed baseline differs")
    for day, year, options in days:
        if sum(bool(b) for b in options) >= 2:
            yield day, year, [
                sorted(b.values(), key=lambda t: t["rank"]) for b in options
            ]


def daily(picks):
    wins = [t for t in picks if not t["failed"]]
    fixtures = Counter(f for t in picks for f in t["fixtures"])
    failures = Counter(i for t in picks for i in t["failed"])
    return dict(
        n=len(picks),
        wins=len(wins),
        lostAll=int(not wins),
        multipleLoss=int(len(picks) - len(wins) >= 2),
        repeated=int(max(fixtures.values()) > 1),
        sharedLoss=int(max(failures.values(), default=0) > 1),
        net=sum(t["odd"] for t in wins) - len(picks),
    )


def stats(rows):
    if not rows:
        return None
    totals = Counter()
    streak = longest = peak = drawdown = 0
    for row in rows:
        totals.update(row)
        streak = streak + 1 if row["lostAll"] else 0
        longest = max(longest, streak)
        peak = max(peak, totals["net"])
        drawdown = max(drawdown, peak - totals["net"])
    return dict(
        totals,
        days=len(rows),
        sizes=dict(Counter(r["n"] for r in rows)),
        roi=totals["net"] / totals["n"],
        drawdown=drawdown,
        longest=longest,
        lostAllRate=totals["lostAll"] / len(rows),
        dailySD=float(np.std([r["net"] for r in rows])),
    )


def summarize(rows):
    if not rows:
        return None
    idx = np.unique([week(d) for d, _, _ in rows], return_inverse=True)[1]
    counts = np.bincount(idx)
    draws = np.random.default_rng(42).integers(len(counts), size=(2000, len(counts)))
    out = {}
    for cap in CAPS:
        out[cap] = stats([p[cap] for _, _, p in rows])
        for key in ("lostAll", "net"):
            delta = [p[cap][key] - p[3][key] for _, _, p in rows]
            totals = np.bincount(idx, weights=delta)
            out[cap][key + "DeltaInterval"] = np.quantile(
                totals[draws].sum(1) / counts[draws].sum(1), [0.025, 0.975]
            ).tolist()
    return out


def evaluate(days, order):
    rows = [(d, y, {c: daily(choose(b, c, order)) for c in CAPS}) for d, y, b in days]
    equal = [r for r in rows if len({s["n"] for s in r[2].values()}) == 1]
    return dict(
        all=summarize(rows),
        equal=summarize(equal),
        three=summarize([r for r in equal if r[2][3]["n"] == 3]),
        seasons={y: summarize([r for r in rows if r[1] == y]) for y in (24, 25)},
    )


if __name__ == "__main__":
    days = list(replay(Path(sys.argv[1]), Path(sys.argv[2])))
    result = evaluate(days, ORDER)
    result["alternativeOrders"] = {
        "".join(map(str, o)): evaluate(days, o)["three"]
        for o in permutations(ORDER)
        if o != ORDER
    }
    print(json.dumps(result, indent=2, allow_nan=False))
