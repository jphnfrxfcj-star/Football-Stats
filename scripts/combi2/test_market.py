import unittest
from market import fair, choose
from weekend import candidates, greedy


class PriceTest(unittest.TestCase):
    def test_normalization(self):
        self.assertAlmostEqual(fair(150, 2.8) + fair(280, 1.5), 1)
        self.assertIsNone(fair(150, 0))

    def test_model_order_matches_reference(self):
        games = [
            dict(
                teams=(str(i), str(i + 10)),
                league="I1",
                prices=[120 + i, 175, 185],
                opposite=[4, 2, 1.9],
                goals=(1, 1),
                p=[0.72 + i * 0.02, 0.5, 0.55],
            )
            for i in range(7)
        ]
        import numpy as np

        models = [[np.zeros(3), np.zeros(8)] for _ in range(3)]
        chosen = choose(games, models, [])
        self.assertEqual(
            [t["ids"] for t in chosen[0]],
            [t["ids"] for t in greedy(candidates(games))[:2]],
        )
        for row in chosen:
            ids = [j for t in row for j, _ in t["ids"]]
            self.assertEqual(len(ids), len(set(ids)))
