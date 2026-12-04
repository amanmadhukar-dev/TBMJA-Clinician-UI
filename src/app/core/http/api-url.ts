import { environment } from '../../../environments/environment';

/** True for requests to our own backends (doctors' API and Common-API), false for anything else. */
export const isApiUrl = (url: string): boolean =>
  [environment.apiBaseUrl, environment.authApiUrl].some((base) => url.startsWith(base));

/**
 * Add this header to a request that should NOT pop up an error dialog when it fails
 * (background / best-effort calls). The error interceptor strips it before sending.
 */
export const SKIP_ERROR_DIALOG = 'X-Skip-Error-Dialog';
