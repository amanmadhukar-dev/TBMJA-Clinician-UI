// Renders src/environments/environment.ci.ts from environment.ci.ts.template.
// Every `<%= NAME %>` placeholder is taken from the process environment (set it in the pipeline),
// else from the defaults below. Secrets (SESSION_STORAGE_ENC_KEY) have no default on purpose.
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../src/environments/', import.meta.url);

const BASE = 'https://amritdemo.piramalswasthya.org/';
const defaults = {
  COMMON_API_BASE: `${BASE}common-api/`,
  CLINICIAN_API_BASE: `${BASE}tbmja-api/`,
  EXTEND_SESSION_URL: '', // empty = derived from CLINICIAN_API_BASE below
  SESSION_WARN_AFTER_MS: String(27 * 60 * 1000),
  SESSION_STORAGE_ENC_KEY: '',
  VIEWER_ANNOTATIONS: 'true',
  VIEWER_MEASUREMENTS: 'false',
};

const values = { ...defaults };
for (const key of Object.keys(defaults)) {
  if (process.env[key] !== undefined && process.env[key] !== '') values[key] = process.env[key];
}
// Base URLs must end with '/', as the services append paths to them.
for (const key of ['COMMON_API_BASE', 'CLINICIAN_API_BASE']) {
  if (!values[key].endsWith('/')) values[key] += '/';
}
if (!values.EXTEND_SESSION_URL) {
  values.EXTEND_SESSION_URL = `${values.CLINICIAN_API_BASE}common/extend/redisSession`;
}
for (const key of ['VIEWER_ANNOTATIONS', 'VIEWER_MEASUREMENTS']) {
  if (!['true', 'false'].includes(values[key])) throw new Error(`${key} must be true or false`);
}
if (!/^\d+$/.test(values.SESSION_WARN_AFTER_MS)) {
  throw new Error('SESSION_WARN_AFTER_MS must be a number of milliseconds');
}
if (!values.SESSION_STORAGE_ENC_KEY) {
  console.warn('WARNING: SESSION_STORAGE_ENC_KEY is empty; stored session data will not be encrypted.');
}

const template = readFileSync(new URL('environment.ci.ts.template', dir), 'utf-8');
const output = template.replace(/<%=\s*([A-Z_]+)\s*%>/g, (_, name) => {
  if (!(name in values)) throw new Error(`Unknown placeholder ${name} in environment.ci.ts.template`);
  // Values go into single-quoted TS strings.
  return String(values[name]).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
});
writeFileSync(new URL('environment.ci.ts', dir), output);
console.log('Wrote src/environments/environment.ci.ts');
