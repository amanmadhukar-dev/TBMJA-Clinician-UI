#!/usr/bin/env node
/**
 * Cornerstone's emscripten WASM codecs (@cornerstonejs/codec-*) ship a Node-only
 * branch that `require('fs')` / `require('path')`. Webpack-based builds stub these
 * with resolve.fallback; Angular's esbuild builder has no equivalent option, so we
 * add the standard `"browser": { "fs": false, "path": false }` package field, which
 * esbuild honours when bundling for the browser.
 *
 * Runs on `postinstall`; idempotent and version-agnostic (patches every codec package).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'node_modules', '@cornerstonejs');
if (!existsSync(dir)) process.exit(0);

let patched = 0;
for (const name of readdirSync(dir).filter(n => n.startsWith('codec-'))) {
  const file = join(dir, name, 'package.json');
  if (!existsSync(file)) continue;
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  const browser = typeof pkg.browser === 'object' && pkg.browser ? pkg.browser : {};
  if (browser.fs === false && browser.path === false) continue;
  pkg.browser = { ...browser, fs: false, path: false };
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
  patched++;
}
if (patched) console.log(`[patch-cornerstone-codecs] patched ${patched} package(s)`);
