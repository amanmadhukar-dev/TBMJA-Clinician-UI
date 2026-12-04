import { Environment } from './environment.model';

/** Non-secret values for unit tests (`ng test`); no real host is ever called. */
const API = 'http://localhost/';

export const environment: Environment = {
  production: false,
  apiBaseUrl: `${API}tbmja-api/`,
  authApiUrl: `${API}common-api/`,
  extendSessionUrl: `${API}tbmja-api/common/extend/redisSession`,
  skipNgrokWarning: false,
  sessionWarnAfterMs: 27 * 60 * 1000,
  encKey: '',
  viewer: { annotations: true, measurements: false },
};
