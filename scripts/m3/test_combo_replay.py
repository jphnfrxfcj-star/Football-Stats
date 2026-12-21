import unittest
from combo_replay import run, select


class ComboReplayTest(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {
                "date": "2026-12-19",
                "division": "E0",
                "home": str(i),
                "away": str(i + 3),
                "rate": 6,
                "odd": odd,
                "pro": 0.7,
                "candidate": 0.8,
                "score": [1, 1],
            }
            for i, odd in enumerate([1.25, 2, 2])
        ]

    def test_exact_boundaries(self):
        tickets = select(self.rows, ["pro"], 6)
        self.assertEqual(sorted(t["price"] for t in tickets), [2.5, 4])
        self.assertEqual({t["band"] for t in tickets}, {"2,5–3", "3–4"})

    def test_outcome_does_not_change_selection(self):
        def replay():
            return run(self.rows, ["pro"], 6, 2, lambda r: r["score"])

        before = replay()
        self.rows[0]["score"] = [1, 0]
        after = replay()
        self.assertEqual([t["price"] for t in before], [t["price"] for t in after])
        self.assertEqual([t["won"] for t in after], [False, True])

    def test_no_repeat_or_missing_model(self):
        self.rows[1]["candidate"] = None
        self.rows[2]["away"] = self.rows[0]["home"]
        self.assertFalse(select(self.rows, ["pro", "candidate"], 6))
