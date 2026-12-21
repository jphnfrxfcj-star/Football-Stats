import unittest
from combo_skip import rules, compare
from combo_matched import pair


class SkipTests(unittest.TestCase):
    def test_strict_positive(self):
        ticket = dict(
            price=2,
            season=23,
            p=0.5,
            day="2024-01-01",
            band=0,
            legs=[["B1", 1.25], ["E0", 1.60]],
            won=True,
        )
        self.assertFalse(rules(ticket)["positive"])
        self.assertTrue(rules(ticket)["different"])
        result = compare(
            [ticket, dict(ticket, day="2024-01-02", won=False, p=0.6)], "positive"
        )
        self.assertEqual(result["n"], 1)
        self.assertEqual(result["deltaPerDay"], -0.5)

    def test_common_price_and_day(self):
        games = [
            dict(prices=[v], base=[0.7], teams=(str(i), str(i + 5)))
            for i, v in enumerate([150, 150, 130, 130, 133])
        ]
        a, b = pair(games)
        self.assertLessEqual(abs(a[0] - b[0]), 50000)
        self.assertEqual((len(a[2]), len(b[2])), (2, 3))
        self.assertIsNone(pair(games[:2]))
