import unittest
from itertools import combinations
from weekend import batch_key, greedy, joint, rank


class WeekendTest(unittest.TestCase):
    def test_friday_through_monday_share_cutoff(self):
        dates = [batch_key(dict(day=f"2025-01-{i:02}", year=24)) for i in range(2, 8)]
        self.assertEqual(len(set(dates[1:5])), 1)
        self.assertEqual(len(set(dates)), 3)

    def test_joint_matches_exhaustive_search(self):
        options = sorted(
            [
                dict(mask=mask, ids=(mask,), p=p, odd=2)
                for mask, p in [
                    (3, 0.60),
                    (5, 0.58),
                    (10, 0.56),
                    (48, 0.50),
                    (12, 0.35),
                    (17, 0.4),
                ]
            ],
            key=rank,
        )
        actual = joint(options)
        self.assertEqual(len(actual), 3)
        best = max(
            sum(t["p"] for t in group)
            for group in combinations(options, 3)
            if all(not a["mask"] & b["mask"] for a, b in combinations(group, 2))
        )
        self.assertAlmostEqual(sum(t["p"] for t in actual), best)
        self.assertGreater(best, sum(t["p"] for t in greedy(options)))
        self.assertEqual(greedy(options[-2:], True), [])
