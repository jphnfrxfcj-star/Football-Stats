"""Regression tests for the historical selection and settlement."""

import unittest
from itertools import product

from evaluate import analyze, make_ticket, price_band, relaxed_v3, selection, tickets


def game(i, cents, pro, quality, y=True, clubs=None):
    return dict(
        id=str(i),
        cents=cents,
        rawPrice=cents,
        pro=pro,
        candidate=quality,
        y=y,
        division="E0",
        phase="league",
        names=[str(i)],
        clubs=clubs or [str(i * 2), str(i * 2 + 1)],
        proSource="pro",
        candidateSource="quality",
        eligible=True,
        enough=True,
        assessment=None,
        weak=False,
        qInputs=None,
    )


def slate(games, year=23, day="2023-08-01"):
    absent = [None] * 5
    return dict(
        date=day,
        year=year,
        fixtures=games,
        original=absent,
        updated=absent,
        lower=absent,
        strict=absent,
        unavailableFixtures=0,
    )


class CompareBuilders(unittest.TestCase):
    def test_exact_boundaries_and_disjoint_teams(self):
        games = [
            game(1, 200, 0.8, 0.8),
            game(2, 125, 0.8, 0.8),
            game(3, 200, 0.9, 0.9, clubs=["2", "7"]),
        ]
        counts = list(tickets(games))
        self.assertEqual(len(counts), 2)
        self.assertTrue(all(odd == 2.5 for _, odd in counts))
        self.assertFalse(price_band(2.5, 0))
        self.assertTrue(price_band(2.5, 1))
        self.assertTrue(price_band(3.5, 3))
        self.assertTrue(price_band(4, 3))
        self.assertTrue(price_band(4, 4))
        self.assertFalse(price_band(4.0001, 4))

    def test_changing_outcome_changes_payout_only(self):
        games = [
            game(1, 150, 0.85, 0.55),
            game(2, 150, 0.8, 0.85),
            game(3, 150, 0.55, 0.90),
        ]
        first = selection(slate(games), {})[0][0]
        self.assertEqual(first["V2"]["ids"], ("1", "2"))
        self.assertEqual(first["V3"]["ids"], ("2", "3"))
        games[1]["y"] = False
        second = selection(slate(games), {})[0][0]
        self.assertEqual(first["V3"]["ids"], second["V3"]["ids"])
        self.assertTrue(first["V3"]["won"])
        self.assertFalse(second["V3"]["won"])

    def test_lowered_price_respects_individual_floor(self):
        games = [game(1, 110, 0.8, 0.8), game(2, 195, 0.8, 0.8)]
        self.assertTrue(list(tickets(games)))
        self.assertFalse(list(tickets(games, lowered=True)))

    def test_relaxed_search_matches_exhaustive_search(self):
        for cents in (
            (150, 150, 140, 180, 122, 200, 190, 112),
            (125, 160, 175, 220, 110, 125, 140, 150),
        ):
            games = [
                game(i, price, 0.7, q)
                for i, (price, q) in enumerate(
                    zip(cents, (0.87, 0.84, 0.76, 0.83, 0.95, 0.91, 0.96, 0.88))
                )
            ]
            original = selection(slate(games), {})[0]
            for g in games:
                g["eligible"] = False
            relaxed = relaxed_v3(games)
            self.assertEqual(
                [x.get("V3", {}).get("ids") for x in original],
                [x.get("V3", {}).get("ids") for x in relaxed],
            )

    def test_adaptive_choice_uses_only_finished_earlier_seasons(self):
        days = []
        for year, values in zip((23, 24, 25), product((False, True), repeat=2)):
            games = [
                game(1, 150, 0.85, 0.55),
                game(2, 150, 0.8, 0.85),
                game(3, 150, 0.55, 0.90, y=values[0]),
            ]
            games[0]["y"] = values[1]
            days.append(slate(games, year, f"20{year}-08-01"))
        data = dict(
            days=days, legacy=None, normalization={}, lastPricedDay="2025-08-01"
        )
        original, _ = analyze(data)
        days[2]["fixtures"][0]["y"] = not days[2]["fixtures"][0]["y"]
        revised, _ = analyze(data)
        self.assertEqual(original["adaptive"], revised["adaptive"])
        self.assertEqual(original["adaptive"][24], ["V2"] * 5)

    def test_unknown_probabilities_are_preserved(self):
        one, two = game(1, 145, 0.8, 0.9), game(2, 145, None, None)
        chosen = make_ticket([one, two], 2.1025)
        self.assertIsNone(chosen["pro"])
        self.assertIsNone(chosen["candidate"])
        self.assertTrue(chosen["won"])


if __name__ == "__main__":
    unittest.main()
