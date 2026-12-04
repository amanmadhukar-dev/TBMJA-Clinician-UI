# Doctors UI

Angular app for **Clinical Specialists** (TBMJA): review referred beneficiaries, read their CXR, and record a clinical assessment.
Built on the same foundations as `MMU-UI` (Angular 20, standalone components, Tailwind v4 with the AMRIT blue/white tokens, `{statusCode, data, errorMessage}` API envelope, session-token auth).

## Stack

| Concern    | Choice                                                                         |
| ---------- | ------------------------------------------------------------------------------ |
| Framework  | Angular **20** (current LTS line, same as MMU-UI), standalone + signals, TS 5.9 |
| Node       | **22 LTS** (`.nvmrc`) - Angular 20 supports 20.19+ / 22.12+ / 24, **not** 25     |
| Styling    | Tailwind CSS v4 (`src/tailwind.css` = MMU-UI tokens) + `Common-UI/v2/ui` (ZardUI) components |
| DICOM      | Cornerstone3D **2.19** (`core`, `tools`, `dicom-image-loader`), pinned exactly   |
| Dialogs    | `ZardDialogService` (Common-UI) behind `ConfirmationService`                    |
| Toasts     | `ngx-sonner`                                                                    |

## API error popups

Every failed call to our APIs shows the **server's own message** in a popup (`core/interceptors/error.interceptor.ts`): an HTTP error (`{message}` / `{errorMessage}` in the body, e.g. 404 "Case not found."), or an HTTP 200 whose body says `success: false` / a failing `statusCode`. Without a server message it falls back to a plain-language text (network down, no permission, server error). Popups queue one at a time and identical messages aren't repeated (`ErrorDialogService`). The error is still re-thrown, so pages keep their own retry UI. Not shown: session expiry (has its own dialog), the login screen (shows its own message), and calls that send the `X-Skip-Error-Dialog` header (`SKIP_ERROR_DIALOG`) - background / best-effort ones such as the keep-alive ping, the route guard's session check and the assessments lookup.

## Clinical Assessment API (list + counts)

The listing page is server-driven. Tab numbers (Pending / Completed / Initial / Re-review) come from `GET clinicalAssessment/counts`; the cards come from `POST clinicalAssessment/list` with `{tab, type, sort, vanID, search, page, size}` (`PENDING|COMPLETED`, `INITIAL|RE_REVIEW`, `DATE_LISTED_OLDEST|DATE_LISTED_NEWEST|NAME_AZ`, 0-based page, 20 per page). Both responses use the `{success, message, data}` envelope (`unwrap` also accepts the Common-API's `{statusCode, ...}`). Tab, sub-tab, sort, page and search live in the URL (`?tab=&type=&sort=&page=&q=`). `ApiCase` is mapped to the beneficiary card in `case-api.mapper.ts`.

**Who may edit (`draftEditable`):** the **beneficiary** response's top-level `draftEditable` is the single source of truth - the page does not derive editability from the review lock, the list card, the assessments call or the case status (a missing key means read-only). The detail page also calls `GET clinicalAssessment/case/{caseID}/assessments` (silent on failure) for the saved draft, past submitted assessments and their `cxrAnnotations` (field names from the backend's draft sample, advice as four booleans). Not editable = the whole form is read-only and **Save draft / Submit are disabled**, with a banner above it: *no one in review* -> **Review** button (`POST .../review`, after which the beneficiary call is asked again for `draftEditable`); *another doctor* -> "In review by Dr X until ..." (the draft is shown read-only); *completed* -> read-only. A 409 or `draftEditable: false` in a draft / submit response flips the page back to read-only.

**Visits in the assessment form:** a *Visit* dropdown above the form lists every submitted visit (from `GET .../assessments`, `visitNo` / date / outcome) plus, while the case is open, the current assessment (`Visit N+1 · new assessment | draft in progress`). The current one is the editable form (subject to the review-lock rules); picking a submitted visit shows that visit's values **read-only** (no Save draft / Submit / Cancel, "Submitted by Dr X on <date>"). The current form stays mounted while another visit is viewed, so unsaved edits are not lost. A completed case lists only its visits and opens on the latest. With no submitted visits there is no dropdown. The old text list of previous visits was removed.

**Assessment form (draft + submit):** a draft is saved **only** when the doctor presses *Save draft* (never on field changes): the button sends what is filled in so far to `POST clinicalAssessment/case/{caseID}/assessment/draft` (no validation). Under the fields the form says "Saving draft… / Draft saved / Draft not saved: <reason>" (the call is silent on failure, no popup) and **"Unsaved changes"** after any edit since the last save; leaving with unsaved changes asks for confirmation. *Submit* (validated, with a confirm) calls `.../assessment/submit`, then shows the server's message plus any retest it requested and moves to **Completed** or **Pending > Re-review** by the returned `status`. Body shapes (`assessment-api.mapper.ts`): CXR quality *No* -> only `assessmentDate`, `cxrQualityAdequate: false`, `remarks`; outcome *inconclusive* -> interpretation, notes, outcome, `advice[]`, `otherInvestigationDetails`, **no remarks**; other outcomes -> interpretation, notes, outcome, `remarks`. Outcomes map to `NORMAL | SUGGESTIVE_OF_TB | NOT_SUGGESTIVE_OF_TB | INCONCLUSIVE`; advice to `NAAT | OTHER_INVESTIGATIONS` (confirmed by the samples) and `REPEAT_CXR | REFER_HIGHER_CENTRE` (**inferred** from the saved assessment's `adviceRepeatCxr` / `adviceReferHigherCentre` flags). The interpretation is free text, sent as the single `cxrInterpretation` string. The saved draft is read back from `/assessments`.

**Mark in review:** each pending card without a reviewer has a *Mark in review* button (outside the card link) that calls `POST clinicalAssessment/case/{caseID}/review` (method and empty body are an assumption - only the path was given), then reloads the page and the tab numbers. Cards already in review show "In review by you / <doctor> · until <time>" (from `inReview` in the list response) and no button. Failures (e.g. already in review) show the server's message in the error popup.

**Beneficiary detail:** one call, `GET clinicalAssessment/case/{caseID}/beneficiary` (the card's `caseID`). That response does not carry the case status or date listed, so the list card hands them over when the doctor clicks (router state, `history.state`, which survives a refresh). Opened from a pasted URL or a new tab there is no list context: the page then assumes Pending / Initial and shows no date listed. The first element of each list is the current record. Clinical Summary mapping (`beneficiary-detail.mapper.ts`): weight / height / BMI = `anthropometry[0]`; temperature = `vitals[0].temperature` (the Normal / Fever label is derived in the UI, thresholds are an assumption); pulse, BP, random sugar = `generalExaminations[0]`, falling back to `vitals[0]`; chief complaint / medication = every `opdVisits[]` (complaints, drugs and prescription remarks are separate lists, so they become separate rows) plus `opdNotes[]` (one row each); TB symptoms = `screenings[0]` flags that are true; clinical signs = the examination signs that say "Present"; risk factors = `screenings[0].keyPopulationRiskFactors` (JSON list), else the examination's comma-separated text; HIV status = screening, else examination. Empty sections read "Nothing Relevant Reported". Diagnostics come from `appTests` / `deviceOrders` (a completed device NAAT result beats a stale PENDING app record).

Not in the responses yet, so they fall back to empty: field notes, past assessments, drafts and saved annotations.

Known gaps: the camp (`vanID`) filter is supported by the API but has no UI yet (no camp-list endpoint known); the **CXR Assessment** list is the same API call with `aiInvalidCxr: true` (Clinical Assessment sends `false`); its tab numbers come from the same counts API with `aiInvalidCxr=true`.

## Authentication (same flow and APIs as MMU-UI)

All auth calls go to the AMRIT **Common-API** (`environment.authApiUrl`, e.g. `https://<host>/common-api/`):

| Step | Endpoint | Notes |
|---|---|---|
| Sign in | `POST user/userAuthenticate` | Body `{userName, password, doLogout}`. The password is **encrypted client-side** (`core/auth/password-crypto.ts`: PBKDF2-SHA512 + AES, identical to MMU-UI). |
| Already signed in elsewhere | `POST user/logOutUserFromConcurrentSession` | Login answers `statusCode 5002` + a known message; the login screen asks the user, calls this with `{userName}`, then retries login with `doLogout: true`. |
| Route guard / page reload | `POST user/getLoginResponse` | Server confirms the token is still valid. |
| Keep alive | `POST environment.extendSessionUrl` | After the 27 min idle prompt ("Stay signed in"). **Assumption:** the doctors' API exposes `common/extend/redisSession` like MMU-API does; set `extendSessionUrl` to whatever the backend provides. |
| Sign out | `POST user/userLogout` | Then local storage is wiped. |

Every request to our APIs carries `Authorization` (the `key` from login), `ServerAuthorization` (if a `serverKey` is stored) and cookies (`withCredentials`); other origins never get the token. Session expiry (HTTP 401 or `statusCode 5002`) funnels through `SessionTimeoutService.expire()`.

Session storage layout matches MMU-UI: plain `sessionStorage` `key` + `isAuthenticated`; encrypted (Common-UI `SessionStorageService`) `loginDataResponse`, `userID`, `userName`, `username`, `fullName`, `providerServiceMapID`. The header's role and location are read from the first privilege in the login response (`roles[0].roleName`, then district/state), falling back to "Clinical Specialist" / empty.

Not ported from MMU-UI (not needed yet): first-login security questions (`Status: "new"`), forgot-password, captcha, central-auth capture.

## X-ray annotations

Documents of a device order open in the viewer as **DICOM, PNG or JPEG** (anything else, e.g. a PDF report, is a link). On a pending case the doctor can mark regions (**Box**, **Oval**, **Arrow**) and write a comment for each; the **Annotations** panel lists them. The viewer does not save: the page keeps the marks per image and sends them inside the assessment **Save draft** / **Submit** body (the page-level buttons), so no separate annotations call exists. The body gets `cxrAnnotations: [{ imageID, dicom: null, note: null, annotations: [{ id, tool, comment, shape }] }]` - one entry per image that has marks, **all images every time** (the backend replaces the whole set, so an image the doctor did not touch is sent again with its stored marks; an image whose marks were all removed is sent once with an empty list to clear it); the backend adds author and time. The stored marks come back in the assessments call (`cxrAnnotations` of the open draft, or of the latest submitted assessment for a completed case) and are redrawn when the case opens. PNG / JPEG are decoded into a local Cornerstone image with pixel spacing 1, so their marks are in image pixels. The browser must be allowed to read the signed file URL (S3 CORS) to draw PNG / JPEG into the viewer.

## Common-UI (shared platform UI)

`Common-UI/` is a git submodule (`github.com/PSMRI/Common-UI`), pinned to the same commit as MMU-UI, imported via the `Common-UI/v2/*` path alias. After cloning run `git submodule update --init`. doctors-ui uses its button, input, form, select, radio, radio-group, checkbox, toggle-group, dialog, loader and toast components and its session-storage service. Still app-specific because the kit has no URL-driven equivalent: the Pending/Completed tab strip (kit tabs cannot be driven from query params) and the collapsible sections (kit accordion has no controlled/default-open state).

## Run

```bash
nvm use            # Node 22
npm install        # postinstall patches Cornerstone codecs for esbuild (see below)
npm start          # http://localhost:4200  - talks to the backend set in src/environments/environment.development.ts
npm test           # Karma + Jasmine
npm run lint
npm run build      # production
```

**Environments:** `src/environments/environment.ts` is git-ignored (a local scratch copy, as in MMU-UI and ADMIN-UI); `npm start/build/test` create it from `environment.development.ts` when missing (`scripts/ensure-environment.mjs`), so a fresh clone works. Angular swaps it for a tracked file per configuration: `environment.development.ts` (serve/watch), `environment.prod.ts` (production build), `environment.test.ts` (unit tests). Edit those, not `environment.ts`. If you call `ng` directly on a fresh clone, run `npm run ensure-env` first.

**CI / deployment build:** `npm run build-ci` renders the git-ignored `src/environments/environment.ci.ts` from `environment.ci.ts.template` (`scripts/ci-prebuild.mjs`) and builds with `--configuration ci`. The pipeline sets the values as environment variables; unset ones fall back to `https://amritdemo.piramalswasthya.org/`:

| Variable | Default | Meaning |
|---|---|---|
| `COMMON_API_BASE` | `<base>/common-api/` | Common-API (login, logout, session) |
| `CLINICIAN_API_BASE` | `<base>/tbmja-api/` | Clinical Assessment API |
| `EXTEND_SESSION_URL` | `<CLINICIAN_API_BASE>common/extend/redisSession` | "Stay signed in" endpoint |
| `SESSION_STORAGE_ENC_KEY` | *(none, set it in the pipeline)* | `encKey` for Common-UI's session storage |
| `SESSION_WARN_AFTER_MS` | `1620000` (27 min) | Idle time before the expiry prompt |
| `VIEWER_ANNOTATIONS` / `VIEWER_MEASUREMENTS` | `true` / `false` | Viewer feature flags |

`build-dev` and `build-prod` build with the tracked `environment.development.ts` / `environment.prod.ts`.

**Signing in:** with a real AMRIT user. There is no mock backend and no demo account: every call goes to the APIs configured in `src/environments/` (see *Authentication* and the API sections above).

## What's in it (aligned to the TBMJA PRD - Clinical Specialist)

Flow: **Home > Clinical Assessment card > Line listing (Pending / Completed) > Beneficiary card > Clinical Summary > Start Assessment.**

- **Home** - two cards: **Clinical Assessment** (all referred beneficiaries; badge = total, with "N pending · N completed" from the counts API) and **CXR Assessment** (only those whose CXR image is available, `/cxr-assessment`; each card's numbers come from `GET clinicalAssessment/counts?aiInvalidCxr=false|true`), plus the Dashboard tab. Both open the same list / detail / assessment screens; sections are defined in `features/clinical-assessment/sections.ts` (add a section there + a route entry to add another card).
- **Line listing** - tabs *Pending* (sub-tabs *Initial* / *Re-review*) and *Completed*; sort by Date listed (oldest / newest) or Name A-Z. Default order: Pending oldest first, Completed newest first. Tab, sub-tab and sort live in the URL.
- **Beneficiary card** - name, age/gender, AMRIT ID, Nikshay ID (if any), HoF/Father/Husband, phone (hidden when `9999999999`), village + area type, and result chips for TB Symptoms / CXR / NAAT.
- **Beneficiary screen** - three collapsible sections:
  1. *Clinical Summary* (vitals, chief complaint/medication table, TB symptoms answered "Yes" only, clinical signs "Present" only, risk factors, HIV, field notes; "Nothing Relevant Reported" fallbacks).
  2. *Diagnostics and CXR image viewer* (CXR result/date or reason not conducted, DICOM viewer, CXR AI report PDF, NAAT, Cy-TB and liquid culture only when available). All read-only.
  3. *Clinical Assessment Form* (visit dropdown, header, CXR quality, free-text interpretation, notes, outcome, advice, remarks). Entry button: *Start Assessment* / *Continue Draft* / *Review New Evidence*.
- **After Submit** the backend decides where the case goes and returns its `status` (`COMPLETED` -> Completed tab; `PENDING_RE_REVIEW` -> Pending > Re-review) plus any retest it raised, which the page shows in the confirmation.
- **Dashboard** - `POST clinicalAssessment/dashboard` (indicators 1-4 and 6-8, Sex / Age / Pregnant breakdowns) with Time Period (sent as fromDate/toDate) and Village (`GET clinicalAssessment/dashboard/villages`, sent as villageID) filters. The camp (`vanID`) filter is supported by the API but has no UI yet. Response mapping lives in `dashboard.util.ts`.
- **Removed:** the CDSS knowledge-base calls (`kb/cxr-interpretation`, `kb/assessment-terms`) - those APIs do not exist, so the interpretation is free text only (no option chips, no auto-complete suggestions). The PRD asks for speech-to-text on text fields; the in-app mic button was removed - use the OS/keyboard dictation, or re-add via `assisted-textarea.component.ts`.

## Architecture (mirrors MMU-UI, modernised)

```
src/app
├─ core/
│  ├─ interceptors/   auth (token header) -> loading (spinner) -> error (401/5002, error popups)
│  ├─ guards/         authGuard (server-validated), loginRedirectGuard, unsavedChangesGuard
│  ├─ services/       AuthService, SessionStorageService, SessionTimeoutService,
│  │                  ConfirmationService, SpinnerService
│  ├─ error/          GlobalErrorHandler + ErrorStateService (toast / fatal)
│  └─ models/
├─ shared/components/ ErrorBoundary, Spinner, ConfirmDialog
└─ features/
   ├─ auth/                login
   ├─ layout/              authenticated shell (Home / Dashboard tabs)
   ├─ home/                Clinical Assessment card
   ├─ clinical-assessment/ line list, beneficiary card, detail page, summary, diagnostics,
   │                       assessment form, CasesService + API mappers
   ├─ dashboard/           indicators + pure aggregation (dashboard.util.ts)
   └─ viewer/dicom-viewer/ Cornerstone engine, tool registry, viewer component
```

| MMU-UI                                      | doctors-ui                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `HttpInterceptorService` (one big class)    | Three small functional interceptors; session timer lives in `SessionTimeoutService`   |
| `AuthGuard` calls `validateSessionKey`      | `authGuard` does the same, function-based                                             |
| `ConfirmationService` + `CommonDialog`      | `ConfirmationService.confirm()/alert()` on `ZardDialogService` (Common-UI)            |
| `GlobalErrorHandler` (log + rethrow)        | Logs, then flips `ErrorBoundary` to a recoverable fallback                            |
| `CanDeactivateGuardService`                 | `unsavedChangesGuard` + confirmation modal                                            |
| 27 min idle warning, extend or logout       | Same, `environment.sessionWarnAfterMs`                                                |
| 5002 only handled inside `catchError`       | 5002 (HTTP 200) is detected on the *success* path, where it actually arrives          |

Session expiry (401 or 5002) is funnelled through `SessionTimeoutService.expire()`, which is guarded so a burst of failing calls shows a single dialog.

## Backend configuration

- `src/environments/environment*.ts` set the two services (`authApiUrl` = AMRIT Common-API, `apiBaseUrl` = Clinical Assessment API), `extendSessionUrl`, `encKey`, `skipNgrokWarning` (dev tunnels only) and the viewer flags. There is **no mock backend**: nothing is served in the browser and no sample data ships with the app.
- All Clinical Assessment HTTP is in `features/clinical-assessment/cases.service.ts`; request / response shapes are mapped in `*.mapper.ts` next to it. Auth is in `core/services/auth.service.ts`.
- The DICOM viewer needs the **CXR image address** from the backend (not in any response yet); until then it stays hidden. Image requests already carry the `Authorization` header (`CornerstoneEngine.initDicomLoader`), and the address must be reachable by the browser (WADO-URI, or a proxy in front of PACS).

## DICOM viewer & annotations (future-proofing)

All Cornerstone code is in `features/viewer/dicom-viewer/`:

- `cornerstone-engine.service.ts` - the only place that touches Cornerstone; exposes a small `ViewerHandle`.
- `viewer-tools.ts` - **tool registry**. Length, Angle, Rectangle, Ellipse and Arrow-note tools are already registered but hidden by `environment.viewer.annotations`.
- `dicom-viewer.component` - toolbar is generated from the registry.

**To turn annotations on:** set `viewer.annotations: true` in the environment. To add another tool, append one line to `VIEWER_TOOLS`.
**To persist annotations later:** add `getAnnotations()/setAnnotations()` to `ViewerHandle` (Cornerstone: `annotation.state.getAllAnnotations()` / `addAnnotation()`) and save them with the recommendation via `CasesService`.
Also supported by the library when needed: multiple series/stack scrolling, MPR, segmentation, and compressed transfer syntaxes (JPEG, JPEG-LS, JPEG2000, HTJ2K - decoders are already bundled).

Viewer behaviours: images are pre-loaded so a bad file shows the in-viewer *Retry* message (not a blank page); and if a file's embedded window doesn't overlap its pixel values, an automatic 1st-99th percentile window is used (also on *Reset*). Files must be DICOM Part 10 (with the `DICM` header).

### Build quirks (already handled, don't remove)

- `scripts/patch-cornerstone-codecs.mjs` (postinstall) adds `"browser": {"fs": false, "path": false}` to the Cornerstone codec packages; their WASM loaders reference Node built-ins that esbuild can't resolve.
- `decode.worker.ts` + `webWorkerTsConfig`: the loader's own `new Worker(new URL(...))` lives in `node_modules`, which Angular's builder doesn't bundle, so the app owns the worker and registers it with Cornerstone's worker manager.
- `allowedCommonJsDependencies` silences warnings for Cornerstone's CJS transitive deps.
- The viewer is lazy-loaded (~1.8 MB) - initial bundle stays ~440 kB.

## PRD assumptions & open questions

Implemented as written unless listed here - please confirm with product / clinical team:

1. **CXR-less beneficiaries.** PRD enables Section 2 only if a CXR exists, but children 3-14 and "could not undergo CXR" cases must still be assessed. Only the CXR-specific fields (quality, interpretation) are disabled for them; notes, outcome and advice stay enabled. One constant switches to the literal behaviour: `REQUIRE_CXR_FOR_ASSESSMENT` in `assessment-form.component.ts`.
2. **"CXR image reviewed = Yes"** is referenced but never defined. Treated as *quality adequate = Yes* (and CXR available). Dashboard indicator 7 counts a CXR as reviewed once the case has a submitted assessment.
3. **Clinical interpretation dropdown options** are blank in the PRD and there is no knowledge-base API, so the interpretation is free text for now.
4. **Advice rules overlap.** "Referred to a specialist" -> Completed; if NAAT / Repeat CXR / Other is also ticked the case stays Pending > Re-review.
5. **Save draft** is not a button in the PRD but is implied ("Continue Draft", "without saving changes since the last draft").
6. **Temperature labels** (Hypothermia < 95, Normal <= 99.5, Fever > 99.5 deg F) and the **remarks "alphanumeric"** rule (letters, digits, spaces and . , - / ( ) allowed) are assumptions.
7. **Dashboard** numbering skips indicator 5 in the PRD; outcome % is out of cases with an assigned outcome.
8. **Out of scope here:** offline mode, Confirmed TB Cases / NAAT / Digital CXR modules (only routing flags exist), role-based module hiding beyond this single role, the real API contract.

## Known gaps (intentional for this first cut)

- Session storage uses Common-UI's `SessionStorageService` (ng-cryptostore). `environment.encKey` is empty in dev - set the real key per environment at deploy time, same as MMU-UI.
- Login sends the password as-is; MMU-UI AES-encrypts it before sending - match whatever the doctors API expects in `AuthService.login`.
- No i18n, no pagination, no e2e suite checked in.
