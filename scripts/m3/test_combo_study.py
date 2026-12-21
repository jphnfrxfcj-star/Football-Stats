import unittest
from combo_study import select, features, price


def match(i):
    return dict(
        day="2024-01-01",
        league="B1",
        teams=(str(i), str(i + 10)),
        prices=[150, 150, 150],
        base=[0.7] * 3,
        rich=[0.8] * 3,
        goals=(1, 1),
        shots=(2, 2),
    )


class Study(unittest.TestCase):
    def test_prices(self):
        self.assertEqual(
            [price(v) for v in ["", "0", "1.09", "1.10", "2.1", "4.01"]],
            [0, 0, 0, 110, 210, 0],
        )

    def test_only_earlier_days(self):
        games = [match(1) for _ in range(22)]
        for i, g in enumerate(games):
            g["day"] = f"2024-01-{min(i + 1, 21):02d}"
        games[-2]["goals"] = (10, 0)
        a, b = list(features(games))
        self.assertEqual(a["x"], b["x"])
        self.assertEqual(a["extra"], b["extra"])

    def test_outcome_blind_and_no_repeats(self):
        games = [match(i) for i in range(4)]
        games[1]["teams"] = ("0", "1")
        games[2]["prices"][0] = 0
        self.assertFalse(select(games[:3], 0))
        a = select(games, 0)
        self.assertEqual(len(a), 4)
        for g in games:
            g["goals"] = (0, 0)
        self.assertEqual(
            {k: v[0] for k, v in a.items()},
            {k: v[0] for k, v in select(games, 0).items()},
        )

    def test_exact_boundaries(self):
        for p, b in [(125, 1), (150, 2), (200, 2)]:
            a, c = match(1), match(2)
            a["prices"][0] = 200
            c["prices"][0] = p
            self.assertIn(("A", b), select([a, c], 0))

    def test_equal_day_comparison(self):
        from combo_summary import size_test, stats

        games = [match(i) for i in range(5)]
        for g, p in zip(games, [155, 155, 135, 135, 135]):
            g.update(year=24)
            g["prices"][0] = p
        self.assertFalse(list(size_test(games[:2])))
        rows = list(size_test(games))
        self.assertEqual([len(t["legs"]) for t in rows], [2, 3])
        rows[0]["won"] = False
        self.assertAlmostEqual(stats(rows)["drawdown"], 1)
        self.assertEqual(stats(rows)["streak"], 1)
