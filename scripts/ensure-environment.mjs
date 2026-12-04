// src/environments/environment.ts is git-ignored (local scratch config, as in MMU-UI / ADMIN-UI).
// Every Angular configuration swaps it for a tracked file via fileReplacements, but the import
// must still resolve, so create it from the development values when a fresh clone lacks it.
import { copyFileSync, existsSync } from 'node:fs';

const dir = new URL('../src/environments/', import.meta.url);
const target = new URL('environment.ts', dir);
if (!existsSync(target)) {
  copyFileSync(new URL('environment.development.ts', dir), target);
  console.log('Created src/environments/environment.ts from environment.development.ts');
}
