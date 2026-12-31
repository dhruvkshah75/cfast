# cfast website

The product site for the cfast CLI: a landing page, an install guide, a command
reference, and the privacy, usage and missing pages. It is static HTML, CSS and
JavaScript with no build step, framework, analytics or backend, and it is
independent of the CLI.

## Preview

From the repository root:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory website/dist
```

Open `http://127.0.0.1:4173/`. The scripts are ES modules, so the files have to
be served; opening them from disk won't work. Copy buttons need HTTPS or
localhost, and select the text instead when the clipboard is unavailable.

## The idea

The site is built around one object made for it: a desk console that does what
cfast does. Every part stands for a feature.

| Part | Feature |
| --- | --- |
| Six keys, `c` `f` `a` `s` `t` and Enter | Bare `cfast` tests the file you saved last |
| Cartridge | Your `.cpp`, coloured by Codeforces rating |
| Cartridges on the table | `cfast contest`: a file for every problem |
| Cards and tray | Samples from the browser, and your own cases |
| Cards rushing through | `cfast stress`: the one that fails is kept |
| Screen | What the terminal prints |
| Dials | CPU time and memory against the problem's limits |
| Lamps | One per test |
| Strip | `stderr`, kept apart from the checked output |
| Watch light | On while `cfast watch` is running |
| Guarded switch | `cfast submit`: the guard opens only when every test passes |

Colour means the state of a run and nothing else: amber is waiting, mint is
passed, blush is failed.

Everything the screen prints was recorded from the real CLI. Don't edit it by
hand; see [Recording output](#recording-output).

## Files

```text
dist/
  index.html install.html commands.html privacy.html terms.html 404.html
  styles.css
  js/main.js        entry: header, copy buttons, motion setting, loading order
  js/home.js        landing page: which section runs what on the console
  js/guide.js       the other pages
  js/router.js      page changes without a reload
  js/leaving.js     the old page, held above the new one while it is wiped away
  js/cells.js       p5.js: result flood, page wipe, section edges
  js/viewport.js    the size to draw at, steady while a phone's address bar moves
  js/programs.js    the example solutions, problems, samples and ratings
  js/runs.js        recorded output, colour codes included
  js/ansi.js        reads that output
  js/stage/         Three.js: machine (model), player (movement), stage
                    (camera and scroll), screen, light
  vendor/           trimmed Three.js and p5.js, with their licenses
  assets/           fonts with licenses, console picture, favicon, social image.
                    Geist Mono is not used by the site; tools/record_demo.py
                    uses it for the README clip
vendor/             entry files and script that rebuild dist/vendor
CONTENT.md          product facts, page outline and design notes
```

## How it fits together

- **Loading.** HTML, CSS, fonts and the small scripts come first (about 110 KB
  compressed). Three.js follows, then p5.js.
- **Layout drives the 3D.** An element with `data-stand` says where the console
  sits, `data-shot` names a camera shot from `SHOTS` in `stage.js`, and
  `data-stop` marks text that moves the camera to another shot as it scrolls.
  The console keeps clear of whichever side the text is on.
- **Drawing on demand.** Nothing is drawn unless something moved, and the
  resolution drops if the device can't keep up.
- **Page changes.** `router.js` puts the new `<main>` in place first and lifts the
  old page into a layer above it. Then a ring of p5.js cells runs from the link
  that was pressed to beyond the edge of the window, taking the old page with it.
  The console stays alive and glides to its next position. Links are ordinary
  links: if anything fails, the browser loads the page normally.
- **Transitions always finish.** Nothing may wait once it is moving. The next page
  is fetched ahead, and `Stage.warm` draws every part of the console once at the
  start, so neither the network nor the graphics card can hold up a change.
  Section edges only break up while the page scrolls, and close when it stops.
- **Fallbacks.** Without JavaScript the pages are complete, with a picture of the
  console. Without WebGL the same picture is used. With reduced motion, or
  *Pause motion* in the footer, runs show their result at once and pages change
  instantly.

To add a page, copy an existing one, set `data-page` on `<main>`, and export a
controller with that name from `guide.js` if the console should do something.

## Recording output

The examples use contest 1 with the programs shown on the site. `runs.js` holds
what cfast printed for each, including the random tests that `stress` dealt.
Paste new output with its colours, writing the escape character as `\x1b`:

```bash
cfast --color always > ok.ansi
```

- The site describes the version of cfast that has `submit`, `watch`, `stress`,
  `contest` and its own browser extension.
- Commands that need the browser were recorded with the real extension on a local
  practice page, the way `tests/e2e` does it. The site says so next to the
  submission. Never record a submission against the live Codeforces site.
- Line numbers in the code sample must match the recorded debug output, and the
  random inputs must come from the same generator and seeds.

## Updating Three.js or p5.js

`dist/vendor` holds only the parts of each library the site uses. To change a
version or use another part, edit `vendor/*-entry.js` and run, from an empty
folder:

```bash
npm install three@0.188.0 p5@2.4.0 esbuild
node /path/to/cfast/website/vendor/build.mjs
```

The files are named by version because they are cached for a year. The build
replaces p5's error-message module, which otherwise downloads translations from
a public CDN on every visit.

## Hosting

### Vercel

Production: [cfast.vercel.app](https://cfast.vercel.app).

The repository root contains `vercel.json`. It serves `website/dist/` as a
static site, with no install or build command, and sets long cache times for the
versioned libraries and fonts. No Python server or Node.js application is
deployed. `.vercelignore` limits CLI uploads to the static site and deployment
configuration.

For a new Vercel import, choose the `dhruvkshah75/cfast` GitHub repository,
keep **Root Directory** at the repository root, and use the **Other** framework
preset. The output directory is `website/dist`; leave install and build commands
empty. The `cfast` Vercel project is connected to `dhruvkshah75/cfast`.
Pushes to `main` automatically deploy the production website. Other branches
can receive preview deployments through Vercel's GitHub integration.

To deploy with the official CLI from the repository root after signing in:

```bash
npx vercel link
npx vercel project inspect --non-interactive
npx vercel --prod
```

Confirm the linked owner and project before deploying. Local `.vercel/` state
and environment files are ignored by Git. Vercel serves `404.html` for missing
pages automatically.

### Other static hosts

Publish `website/dist/` with any static host. Configure its custom 404 document
as `404.html` where supported; that page uses root-relative paths, so serve the
site from the root of a domain. No catch-all rewrite is needed. Before moving
domains, update the canonical URLs, social metadata, `robots.txt`, and
`sitemap.xml`. The current Sites preview is private; public access is a separate
hosting setting.

## Checks

```bash
for file in website/dist/js/*.js website/dist/js/stage/*.js; do node --check "$file"; done
```

Then look at each page at desktop, tablet, 390px and 320px widths. Try the
console with a keyboard and by touch, move between pages with links and the back
button, and repeat with reduced motion on, with JavaScript off, and with WebGL
disabled.
