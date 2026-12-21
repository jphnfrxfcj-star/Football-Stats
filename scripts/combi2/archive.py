"""Export reviewed historical prices and labels for the Combi 2 replay."""

import argparse
import json
from pathlib import Path

from combo_study import features, load, replay, train
from combo_summary import identity
from opening_goal import LAST

ROOT = Path(__file__).resolve().parents[2]
DIVISIONS = ("E0", "D1", "SP1", "I1", "F1", "B1")


def prepare(folder, prices, verify_legacy):
    games, coverage, manifest = load(folder, prices)
    study = json.loads((ROOT / "docs/m3/combo-study.json").read_text())
    manifest["fstats.csv"] = manifest.pop(prices.name)
    if (
        manifest != study["manifest"]
        or {k: v for k, v in coverage.items()} != study["coverage"]
    ):
        raise ValueError(
            "Combistudy archive or coverage differs from the frozen reference"
        )
    legacy = None
    if verify_legacy:
        samples = list(features(games))
        train(samples, False)
        train(samples, True)
        data = replay(g for g in samples if g["year"] >= 23)
        tickets = [t for t in data if t["builder"] != "size"]
        primary = [
            t
            for t in tickets
            if t["builder"] == "A" and t["market"] == "O15" and t["band"] == 0
        ]
        legacy = dict(
            choices=len(tickets),
            unique=len(set(map(identity, tickets))),
            primary=len(primary),
            wins=sum(t["won"] for t in primary),
            net=round(sum(t["price"] * t["won"] - 1 for t in primary), 2),
        )
        if legacy != dict(choices=18992, unique=9459, primary=575, wins=286, net=20.37):
            raise ValueError(f"Original simulation differs: {legacy}")

    matches = [
        dict(
            division=g["league"],
            year=g["year"],
            date=g["day"],
            home=g["teams"][0],
            away=g["teams"][1],
            goals=g["goals"],
            cents=g["prices"][0],
        )
        for g in games
        if g["league"] in DIVISIONS and g["year"] >= 23
    ]
    return dict(
        coverage=coverage,
        sha256=manifest,
        legacy=legacy,
        belgianRegularLast=LAST,
        lastPricedDay=max(g["date"] for g in matches if g["cents"]),
        matches=matches,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("prices", type=Path)
    parser.add_argument("--verify-legacy", action="store_true")
    args = parser.parse_args()
    print(json.dumps(prepare(args.archive, args.prices, args.verify_legacy)))
