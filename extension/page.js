// Functions that run inside a Codeforces tab. Chrome copies each one into the
// page on its own, so none of them may use anything defined outside itself.
// If Codeforces changes its HTML, this is the file to fix.

export function readProblem() {
  const statement = document.querySelector(".problem-statement");
  if (!statement) {
    return { state: /just a moment/i.test(document.title) ? "check" : "missing", url: location.href };
  }
  // Newer problems wrap each sample line in a <div>, older ones use <br> or
  // plain newlines.
  const text = (root) => {
    let out = "";
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) out += node.data;
      else if (node.nodeName === "BR") out += "\n";
      else {
        const block = node !== root && node.nodeName === "DIV";
        if (block && out && !out.endsWith("\n")) out += "\n";
        node.childNodes.forEach(walk);
        if (block && !out.endsWith("\n")) out += "\n";
      }
    };
    walk(root);
    return out.replace(/\r/g, "").replace(/\u00a0/g, " ").trim() + "\n";
  };
  const property = (name) => {
    const node = statement.querySelector(`.header .${name}`)?.cloneNode(true);
    node?.querySelector(".property-title")?.remove();
    return node?.textContent.trim() ?? "";
  };
  const amount = (name) => parseFloat(property(name).replace(",", ".")) || undefined;
  const stream = (name, standard) => {
    const value = property(name);
    return !value || /standard|стандартный/i.test(value)
      ? { type: standard } : { type: "file", fileName: value };
  };
  const inputs = [...statement.querySelectorAll(".sample-test .input pre")];
  const outputs = [...statement.querySelectorAll(".sample-test .output pre")];
  const seconds = amount("time-limit");
  return {
    state: "ready",
    problem: {
      name: statement.querySelector(".header .title")?.textContent.trim() ?? "",
      url: location.href,
      timeLimit: seconds && seconds * 1000,
      memoryLimit: amount("memory-limit"),
      interactive: [...statement.querySelectorAll(".section-title")]
        .some((title) => /^(interaction|протокол взаимодействия)/i.test(title.textContent.trim())),
      input: stream("input-file", "stdin"),
      output: stream("output-file", "stdout"),
      tests: inputs.slice(0, outputs.length)
        .map((pre, i) => ({ input: text(pre), output: text(outputs[i]) })),
    },
  };
}

// The problems linked from a contest's front page, in order.
export function readContest() {
  const base = location.pathname.match(/^\/(contest|gym)\/\d+(?=\/?$)/)?.[0];
  const names = new Map();
  for (const link of base ? document.querySelectorAll('a[href*="/problem/"]') : []) {
    const [, index] = new URL(link.href).pathname.match(/\/problem\/([A-Za-z]\d*)$/) ?? [];
    if (!index || !new URL(link.href).pathname.startsWith(`${base}/problem/`)) continue;
    // Each problem is linked twice: once with its letter, once with its name.
    const text = link.textContent.replace(/\s+/g, " ").trim();
    if (!names.has(index) || names.get(index) === index) names.set(index, text || index);
  }
  if (names.size) return { state: "ready", problems: [...names].map(([index, name]) => ({ index, name })) };
  return { state: /just a moment/i.test(document.title) ? "check" : "missing", url: location.href };
}

export function readSubmitPage() {
  if (/just a moment/i.test(document.title)) return { state: "check" };
  if (location.pathname.startsWith("/enter")) return { state: "login" };
  if (!/\/submit(\/|$)/.test(location.pathname)) return { state: "left", url: location.href };
  const form = document.querySelector("form.submit-form");
  if (!form) return { state: "missing", url: location.href };
  const human = form.querySelector('[name="cf-turnstile-response"], [name="g-recaptcha-response"]');
  const button = form.querySelector('.submit, [type="submit"]');
  return {
    state: "form",
    ready: Boolean(button) && !button.disabled && (!human || Boolean(human.value)),
    errors: [...form.querySelectorAll(".error")].map((e) => e.textContent.trim()).filter(Boolean),
  };
}

export function fillSubmitForm(index, code, language) {
  const form = document.querySelector("form.submit-form");
  const choose = (name, matches) => {
    const select = form.querySelector(`select[name="${name}"]`);
    const option = [...(select?.options ?? [])].find(matches);
    if (!option) return false;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  };
  if (!choose("submittedProblemIndex", (o) => o.value.toUpperCase() === index)) {
    return { error: `problem ${index} is not in the submit form; is this contest open to you?` };
  }
  const wanted = language.toLowerCase();
  if (!choose("programTypeId", (o) => o.textContent.toLowerCase().includes(wanted))) {
    const names = [...form.querySelectorAll('select[name="programTypeId"] option')].map((o) => o.textContent.trim());
    return { error: `no language matching "${language}". Available:\n  ${names.join("\n  ")}` };
  }
  const source = form.querySelector('textarea[name="source"], #sourceCodeTextarea');
  if (!source) return { error: "could not find the code box on the submit page" };
  source.value = code;
  source.dispatchEvent(new Event("change", { bubbles: true }));
  return { ok: true };
}

export function clickSubmit() {
  document.querySelector("form.submit-form").querySelector('.submit, [type="submit"]').click();
}

export function readVerdict(index, submission) {
  const rows = [...document.querySelectorAll("tr[data-submission-id]")];
  const row = submission
    ? rows.find((r) => r.dataset.submissionId === submission)
    : rows.find((r) => r.querySelector(`a[href$="/problem/${index}"]`));
  if (!row) return null;
  const read = (name) => row.querySelector(name)?.textContent.replace(/\s+/g, " ").trim() ?? "";
  const cell = row.querySelector(".status-verdict-cell");
  const verdict = read(".status-verdict-cell");
  return {
    submission: row.dataset.submissionId,
    verdict,
    done: Boolean(verdict) && cell.getAttribute("waiting") !== "true" &&
      !/queue|running|testing|judging|pending|очеред|выполняется/i.test(verdict),
    accepted: Boolean(cell?.querySelector(".verdict-accepted")) || /^(accepted|pretests passed)/i.test(verdict),
    time: read(".time-consumed-cell"),
    memory: read(".memory-consumed-cell"),
  };
}
