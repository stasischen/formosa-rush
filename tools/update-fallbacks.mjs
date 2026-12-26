// Run the portal generator on the standalone entrances in a temporary portal layout.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const portal = resolve(process.argv[2]);
const root = mkdtempSync(join(tmpdir(), 'rush-fallback-'));
const dir = join(root, 'games/formosa-rush');
const pages = ['index.html', 'dev.html', 'stage.html'];
const read = path => readFileSync(path, 'utf8');
const convert = (html, from, to) => html.replace('<script src="' + from + 'i18n.js">', '<script src="' + to + 'i18n.js">');
try {
  assert.equal(read('i18n.js'), read(join(portal, 'i18n.js')), 'Update the standalone i18n.js first');
  mkdirSync(dir, {recursive:true});
  cpSync('i18n.js', join(root, 'i18n.js'));
  for (const name of ['lang', 'js']) cpSync(name, join(dir, name), {recursive:true});
  rmSync(join(dir, 'js/stage-test.js'));
  for (const page of pages) writeFileSync(join(dir, page), convert(read(page), '', '../../'));
  // Only dev.html has these two extra font probes. It is never published.
  const allow = JSON.parse(read('lang/allow.json'));
  for (const text of ['雲豹藍鵲台灣黑熊太魯閣高麗菜一顆五十', '阿嬤滷肉飯珍奶超人熱炒起跳85'])
    allow.push({file:'dev.html', text, reason:'字型預載探測'});
  writeFileSync(join(dir, 'lang/allow.json'), JSON.stringify(allow));
  for (const flag of ['--write-fallback', '--static'])
    execFileSync(process.execPath, [join(portal, 'tools/i18n-check.mjs'), 'formosa-rush', flag], {cwd:root, stdio:'inherit'});
  cpSync(join(dir, 'js/main.js'), 'js/main.js');
  for (const page of pages) writeFileSync(page, convert(read(join(dir, page)), '../../', ''));
} finally {
  rmSync(root, {recursive:true, force:true});
}
