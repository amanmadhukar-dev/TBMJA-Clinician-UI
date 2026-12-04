import { Environment } from './environment.model';

/**
 * Production values. angular.json swaps this in for `ng build` (production); the untracked
 * environment.ts is only a local scratch copy (see scripts/ensure-environment.mjs).
 *
 * Hosts and API paths follow MMU-UI's environment.prod.ts.
 */
const commonIP = 'https://amritdemo.piramalswasthya.org/';
const clinicianIP = 'https://amritdemo.piramalswasthya.org/';

const COMMON_API = `${commonIP}common-api/`; // login / logout / session (same service MMU-UI uses)
// ASSUMPTION: context path of the Clinical Specialist backend - confirm with the backend team.
const CLINICIAN_API = `${clinicianIP}tbmja-api/`;

export const environment: Environment = {
  production: true,
  apiBaseUrl: CLINICIAN_API,
  authApiUrl: COMMON_API,
  extendSessionUrl: `${CLINICIAN_API}common/extend/redisSession`,
  skipNgrokWarning: false,
  sessionWarnAfterMs: 27 * 60 * 1000,
  encKey: '',
  viewer: { annotations: true, measurements: false },
};
