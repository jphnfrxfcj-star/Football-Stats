import unittest
from mixed import select


def game(home, away):
    return dict(
        teams=(home, away),
        league="E0",
        goals=(2, 1),
        prices=[125, 200, 200],
        rich=[0.8, 0.6, 0.5],
        corrected=[0.8, 0.5, 0.6],
    )


class MixedMarkets(unittest.TestCase):
    def test_different_markets_require_distinct_teams(self):
        self.assertFalse(any(select([game("A", "B"), game("C", "A")])))
        self.assertFalse(any(select([game("A", "B")])))

    def test_ranking_uses_only_probabilities(self):
        games = [game("A", "B"), game("C", "D")]
        bands = select(games)
        self.assertFalse(bands[0])
        ticket = bands[1]["mixed_rich"]
        self.assertEqual(ticket["odd"], 2.5)
        self.assertNotEqual(ticket["ids"], bands[1]["mixed_corrected"]["ids"])
        games[0]["goals"] = (0, 0)
        after = select(games)[1]["mixed_rich"]
        self.assertEqual(ticket["ids"], after["ids"])
        self.assertFalse(after["won"])
