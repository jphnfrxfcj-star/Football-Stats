import unittest
from composition import select


class CompositionTest(unittest.TestCase):
    def test_constraints(self):
        games = [
            dict(
                teams=(str(i), str(i + 10)),
                league="E0",
                prices=[130, 165, 180],
                opposite=[3, 2, 1.9],
                goals=(2, 1),
                p=[0.82, 0.57, 0.5],
            )
            for i in range(6)
        ]
        rows = select(games)
        self.assertFalse(rows["W13"])
        self.assertEqual([len(t["ids"]) for t in rows["W10"]], [2, 2])
        self.assertEqual([len(t["ids"]) for t in rows["W11"]], [3, 3])
        self.assertEqual(len(rows["W12"]), 2)
        for t in rows["W12"]:
            self.assertEqual(sorted(i for j, i in t["ids"]), [0, 1])
        for series in rows.values():
            ids = [j for t in series for j, i in t["ids"]]
            self.assertEqual(len(ids), len(set(ids)))
