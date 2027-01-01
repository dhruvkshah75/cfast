// Waits for requests from the cfast command and carries them out in this
// browser. It talks only to the local cfast program, never to a server.
import { clickSubmit, fillSubmitForm, readContest, readProblem, readSubmitPage, readVerdict } from "./page.js";

const HOST = "com.cfast.bridge";
const INSTALL = "https://cfast.vercel.app/install.html";
const PAGES = ["https://codeforces.com/*", "https://*.codeforces.com/*"];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let port = null;
let opened = 0;

// ---- Connection to the terminal --------------------------------------------

function connect() {
  if (port) return;
  const current = chrome.runtime.connectNative(HOST);
  const started = opened = Date.now();
  port = current;
  const jobs = new Map();
  current.onMessage.addListener(async ({ id, op, ...args }) => {
    if (op === "cancel") { // cfast finished or was stopped with Ctrl+C.
      if (jobs.has(id)) jobs.get(id).stopped = true;
      return;
    }
    // The terminal or browser can go away while a request is still running.
    const reply = (message) => { try { current.postMessage({ id, ...message }); } catch { /* closed */ } };
    const job = { stopped: false, committed: false, progress: (progress) => reply({ progress }) };
    jobs.set(id, job);
    try {
      if (!Object.hasOwn(operations, op)) throw new Error("update the cfast extension: unknown request");
      reply({ ok: true, data: await operations[op](args, job) });
    } catch (error) {
      reply({ ok: false, error: error.message });
    } finally {
      jobs.delete(id);
    }
  });
  current.onDisconnect.addListener(() => {
    void chrome.runtime.lastError; // Expected until `cfast setup` has been run.
    port = null;
    if (Date.now() - started > 5000) setTimeout(connect, 500); // It was working, so retry at once.
  });
}

// An open port keeps this worker alive. The alarm reconnects if it was lost.
chrome.alarms.create("connect", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(connect);
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
connect();

// ---- Problem pages ----------------------------------------------------------

function idFromUrl(url) {
  const path = URL.canParse(url) ? new URL(url).pathname : "";
  let m = path.match(/^\/(contest|gym)\/(\d+)\/problem\/([A-Za-z]\d*)\/?$/);
  if (m) return (m[1] === "gym" ? "gym" : "") + m[2] + m[3].toUpperCase();
  m = path.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z]\d*)\/?$/);
  return m && m[1] + m[2].toUpperCase();
}

function split(pid) {
  const [, gym, contest, index] = pid.match(/^(gym)?(\d+)([A-Z]\d*)$/);
  return { base: `https://codeforces.com/${gym ? "gym" : "contest"}/${contest}`, index };
}

// Run a page.js function. Returns null while the tab is loading or navigating.
async function inTab(tabId, func, ...args) {
  try {
    const [frame] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
    return frame.result ?? null;
  } catch {
    if (!(await chrome.tabs.get(tabId).catch(() => null))) throw new Error("the Codeforces tab was closed");
    return null;
  }
}

async function show(tabId) {
  const tab = await chrome.tabs.update(tabId, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

// Poll a page until accept() likes what it returns. If Codeforces wants to see
// a human, bring the tab forward and let the human answer.
async function waitFor(tabId, func, accept, job, seconds = 25) {
  let deadline = Date.now() + seconds * 1000;
  let asked = false;
  let last = null;
  let missingSince = null;
  while (Date.now() < deadline) {
    if (job.stopped && !job.committed) throw new Error("stopped");
    last = (await inTab(tabId, func)) ?? last;
    if (last && accept(last)) return last;
    // A page that loaded without what we need will not grow it later.
    missingSince = last?.state === "missing" ? missingSince ?? Date.now() : null;
    if (missingSince && Date.now() - missingSince > 6000) return last;
    if (last?.state === "check" && !asked) {
      asked = true;
      deadline = Date.now() + 120_000;
      await show(tabId);
      job.progress("Codeforces is checking your browser. Finish the check in the tab that just opened.");
    }
    await sleep(250);
  }
  return last;
}

// Held in memory only; the browser forgets it when it closes.
const hold = (pid, problem) => chrome.storage.session.set({ [pid]: problem });

async function samples({ pid, open, fresh }, job) {
  if (!fresh) {
    const held = (await chrome.storage.session.get(pid))[pid];
    if (held) return { from: "already loaded", problem: held };
  }
  for (const tab of await chrome.tabs.query({ url: PAGES })) {
    if (idFromUrl(tab.url) !== pid) continue;
    const page = await inTab(tab.id, readProblem);
    if (page?.state === "ready") {
      await hold(pid, page.problem);
      return { from: "from the open tab", problem: page.problem };
    }
  }
  if (!open) return null;

  const { base, index } = split(pid);
  const tab = await chrome.tabs.create({ url: `${base}/problem/${index}`, active: false });
  const page = await waitFor(tab.id, readProblem, (p) => p.state === "ready", job)
    .finally(() => chrome.tabs.remove(tab.id).catch(() => {}));
  if (page?.state !== "ready") {
    throw new Error(`could not read ${pid} from Codeforces. Check the ID, and that the contest has started.`);
  }
  await hold(pid, page.problem);
  return { from: "from Codeforces", problem: page.problem };
}

chrome.action.onClicked.addListener(async (tab) => {
  connect();
  const pid = idFromUrl(tab.url ?? "");
  const page = pid && (await inTab(tab.id, readProblem));
  const ok = page?.state === "ready";
  if (ok) await hold(pid, page.problem);
  await sleep(opened + 500 - Date.now()); // Without the cfast command, the port closes within moments.
  if (!port) {
    await chrome.action.setTitle({ tabId: tab.id, title: "Install the cfast command, then run: cfast setup" });
    await chrome.tabs.create({ url: INSTALL });
    return;
  }
  await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: ok ? "#15803d" : "#b91c1c" });
  await chrome.action.setBadgeTextColor({ tabId: tab.id, color: "#ffffff" });
  await chrome.action.setBadgeText({ tabId: tab.id, text: ok ? "✓" : "?" });
  await chrome.action.setTitle({
    tabId: tab.id,
    title: ok ? `${pid} is ready. Run: cfast ${pid}` : "Open a Codeforces problem first",
  });
});

async function contest({ contest: id }, job) {
  const [, gym, number] = id.match(/^(gym)?(\d+)$/);
  const url = `https://codeforces.com/${gym ? "gym" : "contest"}/${number}`;
  const tab = await chrome.tabs.create({ url, active: false });
  const page = await waitFor(tab.id, readContest, (p) => p.state === "ready", job)
    .finally(() => chrome.tabs.remove(tab.id).catch(() => {}));
  if (page?.state !== "ready") {
    throw new Error(`could not read contest ${id} from Codeforces. Check the number, and that it has started.`);
  }
  return { problems: page.problems };
}

// ---- Submitting -------------------------------------------------------------

async function submit({ pid, code, language }, job) {
  const { base, index } = split(pid);
  const unsure = "Check your submissions on Codeforces before trying again.";
  const tab = await chrome.tabs.create({ url: `${base}/submit`, active: false });
  let keepTab = false;
  try {
    let page = await waitFor(tab.id, readSubmitPage, (p) => p.state !== "check" && p.state !== "missing", job);
    if (page?.state === "login") {
      keepTab = true;
      await show(tab.id);
      throw new Error("you are not logged in to Codeforces. Log in using the tab that just opened, then submit again.");
    }
    if (page?.state !== "form") throw new Error(`Codeforces did not open the submit page for ${pid}`);

    const filled = await inTab(tab.id, fillSubmitForm, index, code, language);
    if (!filled?.ok) throw new Error(filled?.error ?? "could not fill in the submit page");

    page = await waitFor(tab.id, readSubmitPage, (p) => p.ready, job, 4);
    if (!page?.ready) {
      await show(tab.id);
      job.progress("Codeforces wants a human check. Finish it in the tab that just opened; cfast will then submit.");
      page = await waitFor(tab.id, readSubmitPage, (p) => p.ready || p.state === "left", job, 120);
    }
    if (!page?.ready) throw new Error("not submitted: the check in the Codeforces tab was not finished");

    // Click exactly once. Never retry: a second click could be a second
    // submission. From here on, Ctrl+C can no longer take it back.
    job.committed = true;
    await inTab(tab.id, clickSubmit);
    page = await waitFor(tab.id, readSubmitPage, (p) => p.state === "left" || p.errors?.length, job, 60);
    if (page?.errors?.length) throw new Error(`Codeforces rejected the submission: ${page.errors.join(" ")}`);
    if (page?.state !== "left") {
      keepTab = true;
      throw new Error(`Codeforces did not confirm the submission. ${unsure}`);
    }
    job.progress("submitted, waiting for the verdict ...");

    let id = null;
    let last = "";
    let changed = Date.now();
    for (const deadline = Date.now() + 600_000; Date.now() < deadline && !job.stopped; await sleep(500)) {
      const result = await inTab(tab.id, readVerdict, index, id);
      if (result) {
        id = result.submission;
        if (result.done) return { ...result, url: `${base}/submission/${id}` };
        if (result.verdict !== last) {
          if (result.verdict) job.progress(result.verdict);
          last = result.verdict;
          changed = Date.now();
        }
      }
      // Codeforces normally updates this page live. Reload if it goes quiet.
      if (Date.now() - changed > 10_000) {
        changed = Date.now();
        await chrome.tabs.reload(tab.id);
      }
    }
    throw new Error(`submitted, but no verdict yet. ${unsure}`);
  } finally {
    if (!keepTab) await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

const operations = {
  ping: async () => chrome.runtime.getManifest().version, // cfast warns if it is outdated.
  samples,
  contest,
  submit,
};
