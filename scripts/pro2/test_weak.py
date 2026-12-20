import unittest
from weak_report import study, report


def row(p, y, scored=12, division="I1", year=25):
    team = dict(scored=scored, against=15, overs=8, xg=None, xga=None)
    return dict(
        p=p, y=y, division=division, year=year, date=f"20{year}-09-01", a=team, b=team
    )


class ProfileTest(unittest.TestCase):
    def test_bounds_and_matching(self):
        rows = [
            row(0.70, 1),
            row(0.80, 0),
            row(0.72, 0, 13),
            row(0.73, 1, 13),
            row(0.71, 1, 13, "E0"),
            row(0.71, 1, 13, year=24),
        ]
        result = study(rows)
        self.assertEqual(result["profile"]["n"], 1)
        self.assertEqual(result["matched"]["controlObserved"], 0)
        self.assertAlmostEqual(result["matched"]["differenceInErrors"], 1.02)

    def test_missing_xg_and_cutoff(self):
        m = row(0.74, 1, year=26)
        later = {**m, "date": "2026-12-13"}
        result = report([m, later])
        self.assertEqual(result["recentN"], 1)
        self.assertEqual(result["xgN"], 0)
        self.assertEqual(result["xg"]["profile"]["n"], 0)


if __name__ == "__main__":
    unittest.main()
