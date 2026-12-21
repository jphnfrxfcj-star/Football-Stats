"""Compare two and three legs at similar ticket prices on common days."""

from itertools import combinations, groupby
from math import prod
from pathlib import Path
import json
import sys
import numpy as np
from datetime import date
from collections import defaultdict
from combo_study import load, features, train
from combo_summary import stats


def pair(day):
    options = sorted([g for g in day if g["prices"][0]], key=lambda g: -g["base"][0])[
        :12
    ]

    def candidates(n):
        for legs in combinations(options, n):
            cents = prod(g["prices"][0] for g in legs) * 100 ** (3 - n)
            if (
                2000000 <= cents < 2500000
                and len({t for g in legs for t in g["teams"]}) == 2 * n
            ):
                yield cents, prod(g["base"][0] for g in legs), legs

    pairs = (
        (a, b)
        for a in candidates(2)
        for b in candidates(3)
        if abs(a[0] - b[0]) <= 50000
    )
    return max(pairs, key=lambda ab: ab[0][1] + ab[1][1], default=None)


def study(rows):
    by_size = [[], []]
    weeks = defaultdict(lambda: [0, 0])
    for day, batch in groupby(rows, key=lambda g: g["day"]):
        selected = pair(list(batch))
        if not selected:
            continue
        week = (date.fromisoformat(day).toordinal() - 1) // 7
        weeks[week][1] += 1
        for i, (price, p, legs) in enumerate(selected):
            won = all(sum(g["goals"]) >= 2 for g in legs)
            by_size[i].append(dict(day=day, price=price / 1e6, p=p, won=won, band=0))
            weeks[week][0] += (1 - 2 * i) * won * price / 1e6
    v = np.array(list(weeks.values()))
    sums = v[np.random.default_rng(42).integers(len(v), size=(2000, len(v)))].sum(1)
    return dict(
        two=stats(by_size[0]),
        three=stats(by_size[1]),
        differenceInterval=np.quantile(
            sums[:, 0] / sums[:, 1], [0.025, 0.975]
        ).tolist(),
    )


if __name__ == "__main__":
    games, _, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    samples = list(features(games))
    train(samples, False)
    print(json.dumps(study(g for g in samples if g["year"] >= 23), indent=2))
