// A small stand-in for Codeforces, served on this machine only. It has
// the same element names that extension/page.js reads, and none of the content.
const { execFileSync } = require("child_process");
const fs = require("fs");
const https = require("https");
const path = require("path");

const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title><style>
body{font:17px/1.55 Georgia,serif;max-width:760px;margin:0 auto;padding:22px 30px;color:#1c1917;background:#fff}
nav{font:600 13px system-ui;color:#57534e;border-bottom:2px solid #e7e5e4;padding-bottom:12px;margin-bottom:20px}
.header{text-align:center;margin-bottom:18px}.title{font:600 24px system-ui}.header div:not(.title){font-size:15px}
.property-title{display:inline}.property-title:after{content:": "}.section-title{font:600 17px system-ui}
.input,.output{border:1px solid #a8a29e;margin-top:-1px}.input .title,.output .title{font:600 14px system-ui;padding:4px 10px;border-bottom:1px solid #a8a29e}
pre{margin:0;padding:6px 10px;background:#f5f5f4;font:15px/1.4 monospace}table{width:100%;border-collapse:collapse;font:15px system-ui}
td,th{border:1px solid #d6d3d1;padding:8px}.verdict-accepted{color:#15803d;font-weight:700}
textarea{width:100%;height:280px;font:14px monospace}</style><nav>Local practice page (stand-in for Codeforces)</nav>${body}`;

const problem = (extra = "") => page("Problem A", `<div class="problem-statement"><div class="header">
<div class="title">A. Pair Sums</div>
<div class="time-limit"><div class="property-title">time limit per test</div>1.5 seconds</div>
<div class="memory-limit"><div class="property-title">memory limit per test</div>256 megabytes</div>
<div class="input-file input-standard"><div class="property-title">input</div>standard input</div>
<div class="output-file output-standard"><div class="property-title">output</div>standard output</div></div>
<p>You are given <i>t</i> pairs of integers. For each pair <i>a</i> and <i>b</i>, print their sum.</p>${extra}
<div class="sample-tests"><div class="section-title">Examples</div><div class="sample-test">
<div class="input"><div class="title">Input</div><pre><div class="test-example-line test-example-line-even">2</div><div class="test-example-line test-example-line-odd">2 3</div><div class="test-example-line test-example-line-odd">10 -4</div></pre></div>
<div class="output"><div class="title">Output</div><pre>
5
6
</pre></div>
<div class="input"><div class="title">Input</div><pre>1<br/>2000000000 2000000000<br/></pre></div>
<div class="output"><div class="title">Output</div><pre>4000000000
</pre></div></div></div></div>`);

const form = (human, error = "") => page("Submit", `<form class="submit-form" method="post">
<p><select name="submittedProblemIndex"><option value="">Choose</option><option value="A">A - Pair Sums</option></select>
<select name="programTypeId"><option value="54">GNU G++17 7.3.2</option><option value="89">GNU G++20 13.2 (64 bit, winlibs)</option><option value="91">GNU G++23 14.2 (64 bit, msys2)</option></select></p>
<textarea id="sourceCodeTextarea" name="source"></textarea><span class="error">${error}</span>
${human ? '<input type="hidden" name="cf-turnstile-response">' : ""}
<input class="submit" type="submit" value="Submit"></form>`);

const status = (verdict, done) => page("My submissions", `<table class="status-frame-datatable">
<tr><th>#</th><th>Problem</th><th>Verdict</th><th>Time</th><th>Memory</th></tr>
<tr data-submission-id="1002"><td>1002</td><td><a href="/contest/9001/problem/A">A - Pair Sums</a></td>
<td class="status-verdict-cell" waiting="${!done}">${done ? `<span class="verdict-${/^Acc/.test(verdict) ? "accepted" : "rejected"}">${verdict}</span>` : verdict}</td>
<td class="time-consumed-cell">15 ms</td><td class="memory-consumed-cell">0 KB</td></tr>
<tr data-submission-id="1001"><td>1001</td><td><a href="/contest/9001/problem/A">A - Pair Sums</a></td>
<td class="status-verdict-cell" waiting="false"><span class="verdict-rejected">Wrong answer on test 1</span></td><td class="time-consumed-cell">0 ms</td><td class="memory-consumed-cell">0 KB</td></tr></table>
<script>setTimeout(()=>{const c=document.querySelector(".status-verdict-cell");if(c.getAttribute("waiting")==="true"){c.innerHTML='<span class="verdict-accepted">Accepted</span>';c.setAttribute("waiting","false")}},1200)</script>`);

// Options a test can change: loggedIn, human, error, check, stuck.
exports.serve = async (site, folder) => {
  site.posts = [];
  const file = (name) => path.join(folder, name);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=codeforces.com",
    "-addext", "subjectAltName=DNS:codeforces.com",
    "-keyout", file("key.pem"), "-out", file("cert.pem")], { stdio: "ignore" });
  const options = { key: fs.readFileSync(file("key.pem")), cert: fs.readFileSync(file("cert.pem")) };
  const server = https.createServer(options, async (request, response) => {
    let posted = "";
    for await (const chunk of request) posted += chunk;
    const { pathname } = new URL(request.url, "https://codeforces.com");
    const html = (body) => response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(body);
    const go = (to) => response.writeHead(302, { location: to }).end();
    if (site.check) return html("<title>Just a moment...</title>");
    if (pathname === "/enter") return html(page("Login", "Login"));
    if (pathname.endsWith("/submit")) {
      if (site.loggedIn === false) return go("/enter");
      if (request.method !== "POST") return html(form(site.human));
      site.posts.push(new URLSearchParams(posted));
      return site.error ? html(form(false, site.error)) : go("/contest/9001/my");
    }
    if (pathname.endsWith("/my")) return html(status("Running on test 3", false));
    if (/^\/(contest\/9001|problemset\/problem\/9001)\/(problem\/)?A$/.test(pathname)) return html(problem());
    if (pathname === "/contest/9001/problem/I") {
      return html(problem('<div class="section-title">Interaction</div>'));
    }
    return html(page("Codeforces", "Nothing here"));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
};
