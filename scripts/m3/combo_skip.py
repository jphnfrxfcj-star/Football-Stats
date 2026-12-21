"""Fixed follow-up on previously generated tickets. No re-selection."""

import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
import numpy as np
from combo_summary import stats


def rules(t):
    legs = t["legs"]
    edge = t["p"] * t["price"] - 1
    leagues = [l[0] for l in legs]
    return {
        "all": True,
        "positive": edge > 0,
        "five": edge >= 0.05,
        "ten": edge >= 0.10,
        "nonpositive": edge <= 0,
        "two": len(legs) == 2,
        "three": len(legs) == 3,
        "fourPlus": len(legs) >= 4,
        "max130": max(l[-1] for l in legs) <= 1.30,
        "min120": min(l[-1] for l in legs) >= 1.20,
        "different": len(set(leagues)) == len(legs),
        "repeat": len(set(leagues)) < len(legs),
        "Belgium": "B1" in leagues,
        "noBelgium": "B1" not in leagues,
    }


def compare(rows, rule):
    selected = [t for t in rows if rules(t)[rule]]
    if not selected:
        return {"n": 0}
    out = stats(selected)
    weekly = defaultdict(lambda: [0, 0, 0, 0])
    for t in rows:
        net = t["price"] * t["won"] - 1
        keep = rules(t)[rule]
        w = (date.fromisoformat(t["day"]).toordinal() - 1) // 7
        r = weekly[w]
        r[0] += net
        r[1] += 1
        r[2] += net * keep
        r[3] += keep
    a = np.array(list(weekly.values()))
    rng = np.random.default_rng(42)
    samples = a[rng.integers(len(a), size=(2000, len(a)))].sum(1)
    delta = (samples[:, 2] - samples[:, 0]) / samples[:, 1]
    out["deltaPerDay"] = (out["net"] - a[:, 0].sum()) / len(rows)
    out["deltaInterval"] = np.quantile(delta, [0.025, 0.975]).tolist()
    out["priceStress"] = sum(
        t["price"] * 0.99 ** len(t["legs"]) * t["won"] - 1 for t in selected
    ) / len(selected)
    out["bySeason"] = {}
    for season in sorted(set(t["season"] for t in rows)):
        s = [t for t in selected if t["season"] == season]
        out["bySeason"][season] = [
            len(s),
            sum(t["won"] * t["price"] - 1 for t in s) / len(s) if s else None,
        ]
    return out


def evaluate(tickets):
    result = {}
    for builder in "ABCD":
        rows = [
            t
            for t in tickets
            if t["market"] == "O15" and t["band"] == 0 and t["builder"] == builder
        ]
        if len(set(t["day"] for t in rows)) != len(rows):
            raise ValueError("Multiple tickets per day")
        result[builder] = {key: compare(rows, key) for key in rules(rows[0])}
    return result


if __name__ == "__main__":
    data = json.loads(Path(sys.argv[1]).read_text())
    print(json.dumps(evaluate(data["tickets"]), indent=2, allow_nan=False))
