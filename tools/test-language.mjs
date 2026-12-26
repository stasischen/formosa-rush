// Load the same classic scripts as index.html for Node-only module tests.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const env = { URL, console, location: { href: 'http://localhost/' }, navigator: {}, document: { documentElement: {} } };
env.window = env;
for (const file of ['i18n.js', 'lang/zh-Hant.js'])
  runInNewContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), env);
globalThis.MGI18N = env.MGI18N;
