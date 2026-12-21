import unittest
from opening_goal import phase, sequence, attach, describe


def game(h, a):
    return dict(
        league="B1",
        year=23,
        day="2024-03-17",
        teams=("x", "y"),
        goals=(len(h), len(a)),
        minutes=(str(h), str(a)),
    )


class OpeningGoalTest(unittest.TestCase):
    def test_phases(self):
        g = game([], [])
        self.assertEqual(phase(g), "regular")
        self.assertEqual(phase(dict(g, day="2024-03-29")), "playoffs")
        self.assertEqual(phase(dict(g, year=26, day="2027-04-04")), "regular")

    def test_stoppage_and_late_equalizer(self):
        s = sequence(game(["45+4", "46"], ["49", "90+2"]))
        self.assertEqual(s, dict(first=0, minute=45, second="extend", equal=True))
        self.assertEqual(sequence(game(["77"], ["33"]))["second"], "equal")
        self.assertEqual(sequence(game([], [])), "nil")

    def test_reject_ambiguity(self):
        self.assertEqual(sequence(game(["33"], ["33"])), "ambiguous")
        self.assertEqual(sequence(game(["92"], [])), "invalid")
        self.assertEqual(sequence(dict(game([], []), goals=(1, 0))), "invalid")

    def test_embargo_and_denominator(self):
        games = [
            game(["10"], []),
            game([], []),
            dict(game([], ["5", "7"]), day="2024-03-18"),
        ]
        attach(games)
        self.assertEqual(games[0]["eventX"], games[1]["eventX"])
        self.assertNotEqual(games[0]["eventX"], games[2]["eventX"])
        self.assertEqual(describe(games)["groups"]["all"]["n"], 2)
