import unittest

from tests.support import payload

from cfast.errors import CfastError
from cfast.judge import same_tokens
from cfast.problems import Limits, Problem, contest_id, problem_id, require_supported


class Ids(unittest.TestCase):
    def test_every_way_to_write_a_problem(self):
        for value, expected in {
            "1032D": "1032D", "1032d": "1032D", "1234B1": "1234B1", "GYM102001a": "gym102001A",
            "https://codeforces.com/contest/1032/problem/D": "1032D",
            "https://m1.codeforces.com/contest/1032/problem/D/": "1032D",
            "https://codeforces.com/gym/102001/problem/a": "gym102001A",
            "https://codeforces.com/problemset/problem/4/A?x=1": "4A",
        }.items():
            self.assertEqual(problem_id(value), expected)

    def test_bad_problems_are_refused(self):
        for value in ("", "D1032", "../1A", "1A/..", "1A\n", "١A", None, 5,
                      "https://evil.com/contest/1/problem/A", "https://notcodeforces.com/contest/1/problem/A"):
            with self.subTest(value), self.assertRaises(CfastError):
                problem_id(value)

    def test_contests(self):
        for value, expected in {
            "1900": "1900", "gym102001": "gym102001", "https://codeforces.com/contest/1900": "1900",
            "https://codeforces.com/gym/102001/standings": "gym102001",
            "https://codeforces.com/contest/1900/problem/B": "1900",
        }.items():
            self.assertEqual(contest_id(value), expected)
        for value in ("", "1900A", "../..", "https://evil.com/contest/1900"):
            with self.subTest(value), self.assertRaises(CfastError):
                contest_id(value)


class Payloads(unittest.TestCase):
    def test_good(self):
        problem = Problem.from_payload(payload("12B2"))
        self.assertEqual((problem.pid, problem.name, len(problem.samples)), ("12B2", "Sum", 1))
        self.assertEqual(Limits.choose(problem.metadata), Limits(1.0, 64.0))
        self.assertEqual(Limits.choose(problem.metadata, seconds=9), Limits(9, 64.0))

    def test_bad(self):
        for change in ({"url": "https://evil.com"}, {"tests": "x"}, {"tests": [{"input": 1, "output": "2"}]},
                       {"timeLimit": -1}, {"timeLimit": True}, {"memoryLimit": "lots"}, {"memoryLimit": float("nan")}):
            with self.subTest(change), self.assertRaises(CfastError):
                Problem.from_payload({**payload(), **change})
        with self.assertRaises(CfastError):
            Problem.from_payload([])

    def test_unsupported(self):
        for metadata in ({"interactive": True}, {"input": {"type": "file"}}, {"output": "stdout"}):
            with self.subTest(metadata), self.assertRaises(CfastError):
                require_supported(metadata)


class Comparison(unittest.TestCase):
    def test_words(self):
        self.assertTrue(same_tokens(b"1  2\r\n\n3", b"1 2\n3\n"))
        self.assertFalse(same_tokens(b"1 2", b"1 2 3"))
        self.assertFalse(same_tokens(b"1.0", b"1"))
        self.assertFalse(same_tokens(b"YES", b"yes"))

    def test_tolerance(self):
        self.assertTrue(same_tokens(b"YES 0.3333333", b"YES 0.33333333", 1e-6))
        self.assertFalse(same_tokens(b"0.34", b"0.33", 1e-6))
        self.assertFalse(same_tokens(b"nan", b"1", 1e-6))
        self.assertFalse(same_tokens(b"NO 1", b"YES 1", 1e-6))


if __name__ == "__main__":
    unittest.main()
