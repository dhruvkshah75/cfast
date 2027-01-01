"""Real C++ programs, compiled and judged by the real command."""

import os
import signal
import subprocess
import sys
import time
import unittest

from tests.support import READ_TWO, CfastCase, save

from cfast import runner
from cfast.compiler import find_compiler


class Verdicts(CfastCase):
    def judge(self, body, code, has, *args, **sample):
        self.write(body)
        save(**sample)
        return self.check(code, "1A", *args, has=has)

    def test_ok(self):
        self.judge("cout<<a+b<<endl;", 0, ["test 1: OK", "PASSED: 1/1"])

    def test_whitespace_is_ignored(self):
        self.judge('cout<<"\\n 3  \\n\\n";', 0, "PASSED: 1/1")

    def test_wrong_answer_shows_everything(self):
        self.judge("cout<<a*b+7;", 1, ["test 1: WA", "--input--\n1 2\n--got--\n9\n--expected--\n3", "FAILED: 0/1"])

    def test_missing_and_extra_output(self):
        self.judge("", 1, "(no output)")
        self.judge('cout<<"3 3";', 1, "WA")

    def test_eps(self):
        self.judge('cout<<"3.0000001";', 1, "WA")
        self.judge('cout<<"3.0000001";', 0, "OK", "--eps", "1e-6")

    def test_crashes(self):
        self.judge('cerr<<"boom";return 7;', 1, ["RE (exit 7)", "--stderr--\nboom"])
        self.judge("abort();", 1, "RE (exit 134)")

    def test_too_slow(self):
        self.judge("volatile long long x=0;while(1)x=x+1;", 1, "TLE")

    def test_stuck_program_is_stopped(self):
        self.judge("while(1)this_thread::sleep_for(1s);", 1, "test 1: TLE (CPU unavailable")

    def test_allocation_failure(self):
        refused = ["RE", "Allocation failed"] if sys.platform == "linux" else "MLE"  # macOS lets it allocate.
        self.judge("vector<char> v(1LL<<30,1);cout<<v[a];", 1, refused)

    def test_too_much_output(self):
        self.judge('while(1)cout<<"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\\n";', 1, "OLE")

    def test_memory_excludes_python(self):
        output = self.judge("cout<<a+b;", 0, "OK")
        measured = float(output.split(" MiB peak RSS")[0].split()[-1])
        program = self.folder / "program"
        subprocess.run([find_compiler(), "-O2", self.folder / "1A.cpp", "-o", program], check=True)
        options, read = (["-l"], runner._read_macos) if sys.platform == "darwin" else \
            (["-f", "%U %S %M"], runner._read_gnu)
        # The same program, started by a shell instead of by Python.
        shell = subprocess.run(["sh", "-c", '"$@"; true', "sh", runner.find_time(), *options, program],
                               input="1 2", capture_output=True, text=True)
        self.assertAlmostEqual(measured, read(shell.stderr)[1], delta=1)

    def test_debug_output_and_short_file_name(self):
        self.judge('cerr<<__FILE__<<":"<<__LINE__;cout<<3;', 0, "--debug (stderr)--\n1A.cpp:3\n")

    def test_quiet_hides_only_passing_details(self):
        output = self.judge("cout<<3;", 1, ["test 1: OK", "test 2: WA"], "-q", tests=(("1 2", "3"), ("1 1", "2")))
        self.assertEqual(output.count("--got--"), 1)

    def test_compile_error(self):
        self.judge("nonsense", 1, "FAILED: compile error")

    def test_ctrl_c_leaves_nothing_running(self):
        self.write('ofstream(getenv("PIDFILE"))<<getpid();while(1)pause();', head="#include <unistd.h>\n" + READ_TWO)
        save()
        pidfile = self.folder / "pid"
        process = self.start("1A", env={**os.environ, "PIDFILE": str(pidfile)}, start_new_session=True)
        deadline = time.time() + 20
        while not (pidfile.exists() and pidfile.read_text()) and time.time() < deadline:
            time.sleep(0.05)
        process.send_signal(signal.SIGINT)
        output, _ = process.communicate(timeout=10)
        self.assertIn("interrupted", output)
        state = subprocess.run(["ps", "-o", "stat=", "-p", pidfile.read_text()], capture_output=True, text=True).stdout
        # Dead, or a zombie (Z) that the system has not cleaned up yet.
        self.assertIn(state.strip()[:1], ("", "Z"))


class Checkers(CfastCase):
    CHECKER = "import sys\ngiven, output, answer = (open(p).read().split() for p in sys.argv[1:])\n"

    def setUp(self):
        super().setUp()
        self.write('cout<<"2 1";')
        save()

    def test_found_by_name(self):
        self.check(1, "1A", has="WA")
        self.write(self.CHECKER + "sys.exit(sorted(output) != given)", "1A_checker.py")
        self.check(0, "1A", has=["checker: 1A_checker.py", "test 1: OK"])

    def test_rejection_and_message(self):
        self.write(self.CHECKER + "print('not a permutation'); sys.exit(1)", "1A_checker.py")
        self.check(1, "1A", has=["test 1: WA", "checker: not a permutation"])

    def test_cpp_checker_given_by_hand(self):
        self.write('ifstream f(v[2]);int x;f>>x;return x==2?0:1;', "mine.cpp",
                   "#include <bits/stdc++.h>\nusing namespace std;\nint main(int,char**v){")
        self.check(0, "1A", "--checker", "mine.cpp", has="OK")

    def test_a_broken_checker_is_not_a_wrong_answer(self):
        self.write("raise ValueError('oops')", "1A_checker.py")
        self.check(1, "1A", has=["checker 1A_checker.py failed", "oops"], lacks="WA")
        self.check(1, "1A", "--checker", "nope.cpp", has="checker not found")
        self.check(1, "1A", "--checker", "1A_checker.py", "--eps", "1", has="not both")


if __name__ == "__main__":
    unittest.main()
