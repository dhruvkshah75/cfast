/*
 * Rebuilds the two trimmed libraries in dist/vendor. The site itself has no
 * build step; run this only to change versions or to use another part of a
 * library. From an empty folder:
 *
 *   npm install three@0.188.0 p5@2.4.0 esbuild
 *   node /path/to/cfast/website/vendor/build.mjs
 */
import { createRequire } from 'node:module';
import { copyFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../dist/vendor');
const require = createRequire(join(process.cwd(), 'package.json'));
const { build } = require('esbuild');

const shared = { bundle: true, format: 'esm', minify: true, legalComments: 'none', logLevel: 'warning' };
const entry = async name => ({ contents: await readFile(join(here, name), 'utf8'), resolveDir: process.cwd() });

await build({
  ...shared, stdin: await entry('three-entry.js'), outfile: join(out, 'three-r188.min.js'),
  banner: { js: '/* three.js r188, trimmed to the parts this site uses. Copyright 2010-2026 three.js authors. MIT: three-LICENSE.txt */' }
});

/*
 * p5 loads translated error messages from cdn.jsdelivr.net as soon as it is
 * imported, and caches them in localStorage. Visitors shouldn't make that
 * request, so the message system is replaced with one that says nothing.
 */
const quiet = {
  name: 'quiet-friendly-errors',
  setup(build) {
    build.onLoad({ filter: /p5[\\/]dist[\\/]fes-[^\\/]+\.js$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      const names = [...source.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(x => x.trim().split(' as ')));
      const say = `const say = () => Object.assign(() => {}, { message: '', styleStrings: [], toString: () => '' });`;
      const make = {
        FES: `class { static languageCode = ['en']; static translationPromise = Promise.resolve(); static disableFriendlyErrors = true; static log = say; static debug = say; static info = say; static warn = say; static error = say; }`,
        TL: `class { static tl = say; static addTranslations() {} toString() { return ''; } }`
      };
      const body = names.map(([local, as = local]) => `export const ${as === 'default' ? 'unused' : as} = ${make[local] || '() => {}'};`).join('\n');
      return { contents: `${say}\n${body}`, loader: 'js' };
    });
  }
};

await build({
  ...shared, stdin: await entry('p5-entry.js'), outfile: join(out, 'p5-2.4.0.min.js'), plugins: [quiet], define: { IS_MINIFIED: 'true' },
  banner: { js: '/* p5.js 2.4.0, trimmed to core, shape, color and math, without its online error messages. Copyright the Processing Foundation and p5.js contributors. LGPL-2.1: p5-LICENSE.txt. Source: https://github.com/processing/p5.js. Rebuild: website/vendor/build.mjs */' }
});

await copyFile(join(process.cwd(), 'node_modules/three/LICENSE'), join(out, 'three-LICENSE.txt'));
await copyFile(join(process.cwd(), 'node_modules/p5/license.txt'), join(out, 'p5-LICENSE.txt'));
