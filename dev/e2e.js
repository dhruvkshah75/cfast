// End-to-end test: real cfast command, bridge and extension; mock Codeforces.
// Run: node dev/e2e.js   (needs Playwright with Chromium)
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { start } = require("./browser");

const GOOD = "#include <bits/stdc++.h>\nusing namespace std;\n// \"quotes\" & <tags> é\n" +
  "int main(){int t;cin>>t;while(t--){long long a,b;cin>>a>>b;cout<<a+b<<\"\\n\";}}\n";

(async () => {
  const site = {};
  const b = await start(site, { headless: true });
  const file = path.join(b.work, "9001A.cpp");
  const step = async (name, check) => { await check(); console.log("ok -", name); };
  const has = (result, code, ...texts) => {
    for (const text of texts) assert(result.output.includes(text), `missing "${text}" in:\n${result.output}`);
    assert.strictEqual(result.code, code, result.output);
  };
  const urls = () => b.context.pages().map((p) => p.url()).filter((u) => u.includes("codeforces"));
  const click = (page) => b.worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    chrome.action.onClicked.dispatch(tab);
    for (let i = 0; i < 50; i++) {
      const text = await chrome.action.getBadgeText({ tabId: tab.id });
      if (text) return text;
      await new Promise((r) => setTimeout(r, 50));
    }
  }, page.url());
  try {
    await step("setup reports the connection", async () => {
      for (let i = 0; i < 20 && !(await b.cfast("setup")).output.includes("is connected"); i++);
      has(await b.cfast("setup"), 0, "is connected");
    });
    fs.writeFileSync(file, GOOD);
    await step("cfast ID opens the page, runs, and closes it", async () => {
      has(await b.cfast("9001a"), 0, "2 from Codeforces", "1.5s CPU, 256 MiB", "PASSED: 2/2");
      assert.deepStrictEqual(urls(), []);
    });
    await step("samples stay in the browser, not on disk", async () => {
      has(await b.cfast(), 0, "PASSED: 2/2");
      assert(!fs.existsSync(path.join(b.home, ".cf/tests/9001A")));
      await b.worker.evaluate(() => chrome.storage.session.clear());
    });
    const page = await b.context.newPage();
    await page.goto("https://codeforces.com/problemset/problem/9001/A");
    await step("an open tab is read without opening another", async () => {
      has(await b.cfast("9001A"), 0, "2 from the open tab", "PASSED: 2/2");
      assert.strictEqual(urls().length, 1);
      await b.worker.evaluate(() => chrome.storage.session.clear());
    });
    await step("the button marks the problem and works after closing the tab", async () => {
      assert.strictEqual(await click(page), "✓");
      await page.close();
      has(await b.cfast("9001A"), 0, "2 already loaded", "PASSED: 2/2");
    });
    await step("the button says so on other pages", async () => {
      const other = await b.context.newPage();
      await other.goto("https://codeforces.com/contest/9001");
      assert.strictEqual(await click(other), "?");
      await other.close();
    });
    await step("interactive problems are recognised", async () => {
      fs.writeFileSync(path.join(b.work, "9001I.cpp"), GOOD);
      const p = await b.context.newPage();
      await p.goto("https://codeforces.com/contest/9001/problem/I");
      has(await b.cfast("9001I"), 1, "interactive problems");
      await p.close();
    });
    await step("submit sends the exact code once and shows the new verdict", async () => {
      has(await b.cfast("submit", "9001A"), 0, "PASSED: 2/2", "Running on test 3", "Accepted (15 ms, 0 KB)", "/submission/1002");
      assert.strictEqual(site.posts.length, 1);
      const post = Object.fromEntries(site.posts[0]);
      assert.strictEqual(post.source.replace(/\r\n/g, "\n"), GOOD);
      assert.deepStrictEqual([post.submittedProblemIndex, post.programTypeId], ["A", "89"]);
      assert.deepStrictEqual(urls(), []);
    });
    await step("another language can be chosen; unknown ones list the options", async () => {
      has(await b.cfast("submit", "9001A", "--force", "--language", "g++23"), 0, "Accepted");
      assert.strictEqual(site.posts[1].get("programTypeId"), "91");
      has(await b.cfast("submit", "9001A", "--force", "--language", "Rust"), 1, "GNU G++17 7.3.2");
      assert.strictEqual(site.posts.length, 2);
    });
    await step("a rejection from Codeforces is shown and not retried", async () => {
      site.error = "You have submitted exactly the same code before";
      has(await b.cfast("submit", "9001A", "--force"), 1, site.error);
      assert.strictEqual(site.posts.length, 3);
      site.error = "";
    });
    await step("a human check is left to the human", async () => {
      site.human = true;
      const running = b.cfast("submit", "9001A", "--force");
      await new Promise((r) => setTimeout(r, 6000));
      assert.strictEqual(site.posts.length, 3);
      const tab = b.context.pages().find((p) => p.url().endsWith("/submit"));
      await tab.evaluate(() => { document.querySelector("[name=cf-turnstile-response]").value = "done"; });
      has(await running, 0, "human check", "Accepted");
      assert.strictEqual(site.posts.length, 4);
      site.human = false;
    });
    await step("Ctrl+C before the click cancels the submission", async () => {
      site.human = true;
      const running = b.cfast("submit", "9001A", "--force");
      await new Promise((r) => setTimeout(r, 2000));
      running.child.kill("SIGINT");
      has(await running, 1, "stopped");
      await new Promise((r) => setTimeout(r, 1000));
      assert.deepStrictEqual(urls(), []);
      assert.strictEqual(site.posts.length, 4);
      site.human = false;
    });
    await step("cfast fetch refreshes what the browser holds", async () => {
      await b.worker.evaluate(() => chrome.storage.session.set({ "9001A": { url: "https://codeforces.com/contest/9001/problem/A", tests: [{ input: "old", output: "old" }] } }));
      has(await b.cfast("fetch", "9001A"), 0, "2 from Codeforces", "A. Pair Sums");
      has(await b.cfast("9001A"), 0, "2 already loaded", "PASSED: 2/2");
    });
    await step("logged out", async () => {
      site.loggedIn = false;
      has(await b.cfast("submit", "9001A", "--force"), 1, "not logged in");
      for (const p of b.context.pages().filter((p) => p.url().includes("/enter"))) await p.close();
    });
    await step("closing the browser leaves a clear message", async () => {
      await b.context.close();
      has(await b.cfast("9001A"), 1, "extension is not connected");
    });
  } finally {
    await b.close().catch(() => {});
  }
})().catch((error) => { console.error(error); process.exit(1); });
