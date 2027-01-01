"""Record the README clip and screenshots from a real browser and terminal.

Everything runs on a virtual screen, with tests/e2e/mock_codeforces.py in place
of Codeforces. Needs: Xvfb openbox xterm xdotool ffmpeg certutil, and
pip install playwright. Run: python3 tools/record_demo.py
"""

import math
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from tests.e2e.browser import Browser  # noqa: E402

IMAGES = ROOT / "docs/images"
DISPLAY = ":87"
WIDTH, HEIGHT = 1460, 720
SPLIT = 760                 # browser on the left, terminal on the right
SHOWN = (1456, 702)         # the terminal cannot fill the last few pixels
ENV = {**os.environ, "DISPLAY": DISPLAY}

SOLUTION = """#include <bits/stdc++.h>
using namespace std;

int main() {
    int t;
    cin >> t;
    while (t--) {
        long long a, b;
        cin >> a >> b;
        cout << a + b << "\\n";
    }
}
"""
OVERFLOW = SOLUTION.replace("long long a, b;", "int a, b;").replace(
    "        cout", '        cerr << "a=" << a << " b=" << b << "\\n";\n        cout')
# Wrong only when the largest value is negative: the samples do not catch it.
SUBTLE = """#include <bits/stdc++.h>
using namespace std;

int main() {
    int n, best = 0;
    cin >> n;
    for (int x; n--;) cin >> x, best = max(best, x);
    cout << best << "\\n";
}
"""
SLOW = "input()\nprint(max(map(int, input().split())))\n"
RANDOM = """import random, sys
random.seed(int(sys.argv[1]))
n = random.randint(1, 4)
print(n)
print(*(random.randint(-5, 5) for _ in range(n)))
"""

OPENBOX = """<openbox_config xmlns="http://openbox.org/3.4/rc"><applications>
<application class="XTerm"><decor>no</decor></application></applications></openbox_config>"""
COLORS = {1: "#ff7b72", 9: "#ff7b72", 2: "#3fb950", 10: "#3fb950", 3: "#d29922", 4: "#79c0ff", 12: "#79c0ff", 6: "#76e3ea"}


def xdo(*args):
    return subprocess.run(["xdotool", *map(str, args)], env=ENV, check=True, capture_output=True, text=True).stdout


def click(x, y):
    xdo("mousemove", x, y)
    xdo("click", 1)


def glide(x, y, steps=28):
    """Move the pointer the way a hand would."""
    start_x, start_y = map(int, re.findall(r"\d+", xdo("getmouselocation"))[:2])
    for step in range(1, steps + 1):
        part = (1 - math.cos(math.pi * step / steps)) / 2
        xdo("mousemove", round(start_x + (x - start_x) * part), round(start_y + (y - start_y) * part))
        time.sleep(0.016)


def enter(text):
    xdo("type", "--delay", 55, text)
    time.sleep(0.15)
    xdo("key", "Return")


def screenshot(name, x, y, width, height):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0",
                    "-video_size", f"{WIDTH}x{HEIGHT}", "-i", DISPLAY, "-frames:v", "1",
                    "-vf", f"crop={width}:{height}:{x}:{y}", str(IMAGES / name)], env=ENV, check=True)


def terminal_shot(name, top=0, height=SHOWN[1]):
    screenshot(name, SPLIT, top, SHOWN[0] - SPLIT, height)


class Studio:
    """The virtual screen with everything on it."""

    def __init__(self):
        self.programs = []
        self.run("Xvfb", DISPLAY, "-screen", "0", f"{WIDTH}x{HEIGHT}x24")
        time.sleep(1)
        self.browser = Browser(
            display=DISPLAY, trust=True, headless=False, no_viewport=True,
            ignore_default_args=["--enable-automation"],
            args=["--test-type", f"--window-size={SPLIT},{HEIGHT}", "--window-position=0,0"])
        self.home, self.solutions = self.browser.home, self.browser.solutions
        config = self.home / "openbox.xml"
        config.write_text(OPENBOX)
        self.run("openbox", "--config-file", config)

    def run(self, *command, **options):
        program = subprocess.Popen(list(map(str, command)), **{
            "env": ENV, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, **options})
        self.programs.append(program)
        return program

    def prepare(self):
        """Everything that should not be seen: compiler cache, font, prompt, pinned button."""
        (self.solutions / "9001A.cpp").write_text(SOLUTION)
        for _ in range(20):
            if self.browser.cfast("9001A")[0] == 0:
                break
            time.sleep(0.3)
        self.browser.forget_samples()
        (self.home / "bin").mkdir()
        command = self.home / "bin/cfast"
        command.write_text(f'#!/bin/sh\nexec {sys.executable} -m cfast "$@"\n')
        command.chmod(0o755)
        (self.home / ".fonts").mkdir()
        shutil.copy(ROOT / "website/dist/assets/geist-mono-400.ttf", self.home / ".fonts")
        (self.home / ".bashrc").write_text(
            r"PS1='\[\e[1;34m\]~/solutions\[\e[0m\] \[\e[1;32m\]$\[\e[0m\] '" + "\nclear\n")
        self.browser.context.pages[0].goto("https://codeforces.com/contest/9001/problem/A")
        colors = [part for number, color in COLORS.items() for part in ("-xrm", f"XTerm*color{number}:{color}")]
        self.run("xterm", "-fa", "Geist Mono", "-fs", "11", "-bg", "#0d1117", "-fg", "#e6edf3", "-b", "14", "+sb", "-bc",
                 *colors, "-T", "Terminal", "-geometry", f"76x36+{SPLIT}+0", "-e", "bash", cwd=self.solutions,
                 env={**self.browser.env, "PATH": f"{self.home / 'bin'}:{os.environ['PATH']}"})
        time.sleep(2.5)
        self.terminal = xdo("search", "--name", "^Terminal$").split()[0]
        xdo("windowmove", self.terminal, SPLIT, 0)
        xdo("windowsize", self.terminal, WIDTH - SPLIT, HEIGHT)
        # Pin the button: extensions menu, pin, close, then click the page.
        for x, y in ((SPLIT - 117, 63), (SPLIT - 186, 224), (SPLIT - 128, 111), (40, 400)):
            click(x, y)
            time.sleep(0.9)
        self.use_terminal()
        xdo("mousemove", 330, 420)
        time.sleep(0.7)

    def use_terminal(self):
        xdo("windowactivate", "--sync", self.terminal)

    def close(self):
        self.browser.quit()
        self.browser.close()
        for program in reversed(self.programs):
            program.terminate()


def record_clip(studio):
    """Click the button, test, submit: about ten seconds."""
    video = studio.home / "demo.mp4"
    recorder = studio.run("ffmpeg", "-y", "-loglevel", "error", "-f", "x11grab", "-framerate", "20",
                          "-video_size", f"{WIDTH}x{HEIGHT}", "-i", DISPLAY,
                          "-c:v", "libx264", "-qp", "0", "-preset", "ultrafast", video, stdin=subprocess.PIPE)
    time.sleep(0.7)
    glide(SPLIT - 149, 63)
    time.sleep(0.15)
    xdo("click", 1)
    time.sleep(0.7)
    screenshot("extension.png", 0, 0, SPLIT, 330)
    glide(1000, 430, 18)
    studio.use_terminal()
    enter("cfast 9001A")
    time.sleep(1.9)
    enter("cfast submit 9001A")
    time.sleep(4.3)
    recorder.communicate(b"q")
    terminal_shot("submit.png", top=182, height=SHOWN[1] - 182)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-filter_complex",
                    f"crop={SHOWN[0]}:{SHOWN[1]}:0:0,fps=12,scale=1180:-1:flags=lanczos,split[a][b];"
                    "[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
                    str(IMAGES / "demo.gif")], check=True)


def take_screenshots(studio):
    (studio.solutions / "9001A.cpp").write_text(OVERFLOW)
    enter("clear; cfast 9001A")
    time.sleep(2.2)
    terminal_shot("wrong-answer.png", height=580)
    for name, text in (("9002C.cpp", SUBTLE), ("9002C_brute.py", SLOW), ("9002C_gen.py", RANDOM)):
        (studio.solutions / name).write_text(text)
    enter("clear")
    time.sleep(0.3)
    enter("cfast stress 9002C")
    time.sleep(3)
    terminal_shot("stress.png", height=360)


def main():
    IMAGES.mkdir(parents=True, exist_ok=True)
    studio = Studio()
    try:
        studio.prepare()
        record_clip(studio)
        take_screenshots(studio)
        print("submissions to the mock:", len(studio.browser.site.posts))
    finally:
        studio.close()


if __name__ == "__main__":
    main()
