import unittest
from spread import choose, daily, stats


class SpreadTest(unittest.TestCase):
    def test_caps_apply_across_markets_and_allow_skipping(self):
        def ticket(market, club):
            return dict(fixtures=["same", club], failed=[("same", market)], odd=2)

        bands = [[ticket("BTTS", "a")], [ticket("O15", "b")], [ticket("BTTS", "c")]]
        self.assertEqual([len(choose(bands, c)) for c in (3, 2, 1)], [3, 2, 1])
        self.assertEqual(daily(choose(bands, 3))["sharedLoss"], 1)
        self.assertEqual(daily(choose(bands, 2))["sharedLoss"], 0)
        bands[1].append(dict(fixtures=["d", "e"], failed=[], odd=2.7))
        self.assertEqual(daily(choose(bands, 1))["wins"], 1)

    def test_drawdown_uses_end_of_day_balance(self):
        lost = daily([dict(fixtures=["a"], failed=["a"], odd=2)] * 2)
        won = daily([dict(fixtures=["b"], failed=[], odd=3)])
        report = stats([lost, lost, won, lost])
        self.assertEqual(report["drawdown"], 4)
        self.assertEqual(report["longest"], 2)
