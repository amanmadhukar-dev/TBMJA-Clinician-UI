export interface Environment {
  production: boolean;
  /** Base URL of the doctors/radiology backend (must end with '/'). */
  apiBaseUrl: string;
  /** AMRIT Common-API base (ends with 'common-api/'): login, logout, session check. Same service MMU-UI signs in against. */
  authApiUrl: string;
  /** Endpoint that extends the server-side session when the doctor answers "Stay signed in". */
  extendSessionUrl: string;
  /**
   * Adds `ngrok-skip-browser-warning` to API requests so an ngrok tunnel doesn't answer with its
   * HTML interstitial page. Dev tunnels only: it is a non-standard header, so the backend's CORS
   * config must allow it, and real servers have no use for it.
   */
  skipNgrokWarning: boolean;
  /** Idle time (ms) after which the "session about to expire" prompt shows. */
  sessionWarnAfterMs: number;
  /** Viewer feature flags - flip on as each capability is productised. */
  /** Key used by Common-UI's SessionStorageService (ng-cryptostore) to encrypt stored values. */
  encKey: string;
  viewer: {
    /** Box / oval / arrow marks with comments on the X-ray. */
    annotations: boolean;
    /** Length / angle tools. Off: pixel spacing isn't calibrated, so mm values could mislead. */
    measurements: boolean;
  };
}
