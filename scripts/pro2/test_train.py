import unittest
import numpy as np
from train import interval, poisson, scores, run


class ReplayTest(unittest.TestCase):
    def test_probabilities(self):
        strength = dict(
            homeLambda=1,
            awayLambda=1,
            probability=1 - 3 * np.exp(-2),
            both=(1 - np.exp(-1)) ** 2,
        )
        self.assertAlmostEqual(poisson(strength, 1), 1 - 5 * np.exp(-2))
        self.assertLess(poisson(strength, 1), poisson(strength, 0))
        self.assertEqual(poisson(strength, 2), strength["both"])

    def test_paired_score(self):
        p = np.array([0.25, 0.75])
        y = np.array([0, 1])
        self.assertAlmostEqual(scores(y, p)["brier"], 0.0625)
        result = interval([0, 0], y, p, 1 - p)
        self.assertEqual(result["weeks"], 1)
        self.assertEqual(result["ci95"], [-0.5, -0.5])

    def test_future_outcomes_do_not_change_selection_or_forecast(self):
        team = dict.fromkeys(
            [
                "scored",
                "against",
                "scoredForm",
                "againstForm",
                "scoredVenue",
                "againstVenue",
                "shots",
                "allowed",
                "blank",
                "dependent",
                "rest",
                "short",
            ],
            1,
        )
        s = dict(homeLambda=1, awayLambda=1, probability=0.55, both=0.4)
        rows = [
            dict(
                year=k,
                division="E0",
                date=f"20{k}-09-01",
                strength=s,
                a=team,
                b=team,
                league=[0.55],
                basis=[0.55],
                ref=[0.5],
                y=[y],
            )
            for k in [21, 22, 23, 24, 25, 26]
            for y in [0, 1]
        ]
        before = run(rows, 0)
        for row in rows:
            if row["year"] >= 24:
                row["y"] = [1]
        after = run(rows, 0)
        self.assertEqual(before["selected"], after["selected"])
        self.assertEqual(before["tuning"], after["tuning"])
        self.assertEqual(
            before["historical"]["candidate"]["forecast"],
            after["historical"]["candidate"]["forecast"],
        )
        self.assertNotEqual(
            before["historical"]["candidate"]["observed"],
            after["historical"]["candidate"]["observed"],
        )


if __name__ == "__main__":
    unittest.main()
