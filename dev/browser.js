// Start Chromium with the real extension and the real bridge, in a throwaway
// home folder. Every host name leads to mock-codeforces.js on this machine, so
// nothing here can reach the real site.
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { serve } = require("./mock-codeforces");

const root = path.resolve(__dirname, "..");

exports.start = async (site, options = {}) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "cfast-e2e-"));
  const profile = path.join(home, ".config/chromium");
  const work = path.join(home, "solutions");
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(work);
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: "", CFAST_HOME: path.join(home, ".cf") };
  const cfast = (...args) => {
    const child = spawn("python3", [path.join(root, "cf.py"), ...args], { cwd: work, env });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    const done = new Promise((resolve) => child.on("close", (code) => resolve({ code, output })));
    return Object.assign(done, { child });
  };
  execFileSync("python3", [path.join(root, "cf.py"), "setup"], { env });
  const server = await serve(site, home);
  const { args = [], prepare, display, ...rest } = options;
  prepare?.(home);
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", ...rest, env: display ? { ...env, DISPLAY: display } : env,
    args: [`--disable-extensions-except=${root}/extension`, `--load-extension=${root}/extension`,
      `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, "--no-proxy-server",
      ...(prepare ? [] : ["--ignore-certificate-errors"]), ...args],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: 10000 }));
  const close = async () => {
    await context.close();
    server.closeAllConnections();
    server.close();
    fs.rmSync(home, { recursive: true, force: true });
  };
  return { context, worker, cfast, env, home, work, close };
};
