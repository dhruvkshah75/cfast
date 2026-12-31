// Record docs/demo.gif and the README screenshots from a real browser and a
// real terminal on a virtual screen. Codeforces is replaced by the local mock.
// Needs: Xvfb openbox xterm xdotool ffmpeg certutil. Run: node dev/record-demo.js
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { start } = require("./browser");

const root = path.resolve(__dirname, "..");
const docs = path.join(root, "docs");
const [W, H, SPLIT] = [1460, 720, 760];
const [CW, CH] = [1456, 702]; // Visible area; the terminal cannot fill the last pixels.
const DISPLAY = ":87";
const X = { ...process.env, DISPLAY };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const xdo = (...args) => execFileSync("xdotool", args.map(String), { env: X });
const children = [];
const background = (command, args, env = X, stdio = "ignore") => {
  const child = spawn(command, args, { env, stdio });
  children.push(child);
  return child;
};
const CODE = `#include <bits/stdc++.h>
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
`;

async function glide(x, y, steps = 28) {
  const [fx, fy] = execFileSync("xdotool", ["getmouselocation"], { env: X }).toString().match(/\d+/g).map(Number);
  for (let i = 1; i <= steps; i++) {
    const k = (1 - Math.cos((Math.PI * i) / steps)) / 2;
    xdo("mousemove", Math.round(fx + (x - fx) * k), Math.round(fy + (y - fy) * k));
    await wait(16);
  }
}
const shot = (file, crop) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0",
  "-video_size", `${W}x${H}`, "-i", DISPLAY, "-frames:v", "1", ...(crop ? ["-vf", `crop=${crop}`] : []), file], { env: X });
const type = async (text) => { xdo("type", "--delay", 55, text); await wait(150); xdo("key", "Return"); };

(async () => {
  background("Xvfb", [DISPLAY, "-screen", "0", `${W}x${H}x24`]);
  await wait(1000);
  const config = path.join(fs.mkdtempSync(path.join(require("os").tmpdir(), "cfast-demo-")), "openbox.xml");
  fs.writeFileSync(config, '<openbox_config xmlns="http://openbox.org/3.4/rc"><applications>' +
    '<application class="XTerm"><decor>no</decor></application></applications></openbox_config>');
  background("openbox", ["--config-file", config]);
  const site = {};
  const b = await start(site, {
    headless: false, viewport: null, display: DISPLAY, ignoreDefaultArgs: ["--enable-automation"],
    args: ["--test-type", `--window-size=${SPLIT},${H}`, "--window-position=0,0"],
    prepare: (home) => { // Trust the mock's certificate inside the throwaway home folder.
      const store = path.join(home, ".pki/nssdb");
      fs.mkdirSync(store, { recursive: true });
      execFileSync("certutil", ["-N", "-d", `sql:${store}`, "--empty-password"]);
      execFileSync("certutil", ["-A", "-d", `sql:${store}`, "-t", "C,,", "-n", "mock", "-i", path.join(home, "cert.pem")]);
    },
  });
  try {
    fs.writeFileSync(path.join(b.work, "9001A.cpp"), CODE);
    for (let i = 0; i < 20 && (await b.cfast("9001A")).code; i++) await wait(300); // Prepare fast compiles off camera.
    await b.worker.evaluate(() => chrome.storage.session.clear());
    const bin = path.join(b.home, "bin");
    fs.mkdirSync(bin);
    fs.symlinkSync(path.join(root, "cf.py"), path.join(bin, "cfast"));
    fs.mkdirSync(path.join(b.home, ".fonts"));
    fs.copyFileSync(path.join(root, "website/dist/assets/geist-mono-400.ttf"), path.join(b.home, ".fonts/m.ttf"));
    fs.writeFileSync(path.join(b.home, ".bashrc"), `PS1='\\[\\e[1;34m\\]~/solutions\\[\\e[0m\\] \\[\\e[1;32m\\]$\\[\\e[0m\\] '\nclear\n`);
    const [page] = b.context.pages();
    await page.goto("https://codeforces.com/contest/9001/problem/A");
    background("xterm", ["-fa", "Geist Mono", "-fs", "11", "-bg", "#0d1117", "-fg", "#e6edf3", "-b", "14", "+sb", "-bc",
      "-xrm", "XTerm*color2:#3fb950", "-xrm", "XTerm*color10:#3fb950", "-xrm", "XTerm*color1:#ff7b72",
      "-xrm", "XTerm*color12:#79c0ff", "-xrm", "XTerm*color4:#79c0ff", "-xrm", "XTerm*color6:#76e3ea",
      "-T", "Terminal", "-geometry", `76x36+${SPLIT}+0`, "-e", "bash"],
      { ...X, ...b.env, DISPLAY, PATH: `${bin}:${process.env.PATH}`, PWD: b.work });
    await wait(2500);
    const terminal = execFileSync("xdotool", ["search", "--name", "^Terminal$"], { env: X }).toString().trim().split("\n")[0];
    xdo("windowmove", terminal, SPLIT, 0);
    xdo("windowsize", terminal, W - SPLIT, H);
    xdo("windowactivate", "--sync", terminal);
    await type(`cd ${b.work}; clear`);
    for (const [x, y] of [[SPLIT - 117, 63], [SPLIT - 186, 224], [SPLIT - 128, 111], [40, 400]]) { // Pin the extension from the browser's menu.
      xdo("mousemove", x, y);
      xdo("click", 1);
      await wait(900);
    }
    xdo("windowactivate", "--sync", terminal);
    xdo("mousemove", 330, 420);
    await wait(700);
    if (process.argv[2] === "--look") return shot(process.argv[3]);

    const button = [SPLIT - 149, 63];
    const video = path.join(b.home, "demo.mp4");
    const recorder = background("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-framerate", "20", "-video_size", `${W}x${H}`,
      "-i", DISPLAY, "-c:v", "libx264", "-qp", "0", "-preset", "ultrafast", video], X, ["pipe", "ignore", "inherit"]);
    await wait(700);
    await glide(...button);
    await wait(150);
    xdo("click", 1);
    await wait(700);
    shot(path.join(docs, "extension.png"), `${SPLIT}:330:0:0`);
    await glide(1000, 430, 18);
    xdo("windowactivate", "--sync", terminal);
    await type("cfast 9001A");
    await wait(1900);
    await type("cfast submit 9001A");
    await wait(4300);
    recorder.stdin.write("q");
    await new Promise((r) => recorder.on("close", r));
    shot(path.join(docs, "submit.png"), `${CW - SPLIT}:${CH - 182}:${SPLIT}:182`);

    // A failing solution, for the wrong-answer screenshot.
    fs.writeFileSync(path.join(b.work, "9001A.cpp"), CODE.replace("long long a, b;", "int a, b;")
      .replace("        cout", '        cerr << "a=" << a << " b=" << b << "\\n";\n        cout'));
    await type("clear; cfast 9001A");
    await wait(2200);
    shot(path.join(docs, "wrong-answer.png"), `${CW - SPLIT}:${CH - 122}:${SPLIT}:0`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", video, "-filter_complex",
      `crop=${CW}:${CH}:0:0,fps=12,scale=1180:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
      path.join(docs, "demo.gif")]);
    console.log("submissions to the mock:", site.posts.length);
  } finally {
    await b.close();
    children.reverse().forEach((child) => child.kill());
  }
})().catch((error) => { console.error(error); children.forEach((c) => c.kill()); process.exit(1); });
