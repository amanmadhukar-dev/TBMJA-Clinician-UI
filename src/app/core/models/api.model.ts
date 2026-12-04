/** Backend envelope shared with the AMRIT APIs (same shape MMU-UI consumes). */
export interface ApiResponse<T = unknown> {
  /** Common-API envelope. The Clinical Assessment API omits it and sends `success` instead. */
  statusCode?: number;
  /** Clinical Assessment API envelope: `{ success, message, data, timestamp }`. */
  success?: boolean;
  data: T;
  errorMessage?: string;
  /** The Clinical Assessment API reports its text here ("Success" / the failure reason) instead of errorMessage. */
  message?: string;
  status?: string;
}

/** statusCode the AMRIT backend returns (with HTTP 200) when the session is gone. */
export const SESSION_EXPIRED_CODE = 5002;
