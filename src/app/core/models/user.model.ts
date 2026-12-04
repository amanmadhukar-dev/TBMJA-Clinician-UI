/** Logged-in Clinical Specialist (PRD: role may be MO and above, chest physician, radiologist, ...). */
export interface ClinicalSpecialist {
  userId: number;
  userName: string;
  fullName: string;
  /** Role name from the user's privileges, e.g. "Chest Physician". */
  specialistType: string;
  /** Cases are limited to this location (PRD: "user's mapped location"). Empty when the login response has none. */
  mappedLocation: string;
}

/** One entry of `previlegeObj` in the AMRIT login response (only the fields this app reads). */
export interface Privilege {
  providerServiceMapID?: number;
  serviceID?: number;
  serviceName?: string;
  stateName?: string;
  districtName?: string;
  roles?: {
    roleName?: string;
    serviceRoleScreenMappings?: {
      providerServiceMapping?: {
        serviceID?: number;
        serviceProviderID?: number;
        stateName?: string;
        districtName?: string;
      };
    }[];
  }[];
}

/** `data` of POST user/userAuthenticate (same payload MMU-UI receives). */
export interface LoginData {
  key: string;
  userID: number;
  userName: string;
  fullName: string;
  isAuthenticated: boolean;
  /** "new" on a user's first login (MMU-UI then forces security-question setup). */
  Status?: string;
  previlegeObj: Privilege[] | null;
  /** The user's roles per service (the AMRIT spelling is "Previlege"); also in user/getLoginResponse. */
  Previlege?: { Role?: string; Service?: string }[] | null;
}

/** Result of a login attempt, with the backend's quirks folded into three cases. */
export type LoginOutcome =
  | { kind: 'ok'; user: ClinicalSpecialist }
  /** Same account is signed in elsewhere; the user may choose to sign that session out. */
  | { kind: 'already-logged-in'; message: string }
  | { kind: 'error'; message: string };
